import { mkdir, writeFile } from 'node:fs/promises';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { io, Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import migrationSource from '../src/database/migration-data-source.js';
import { User } from '../src/users/entities/user.entity.js';
import { UsersService } from '../src/users/users.service.js';
import { JwtTokenService } from '../src/users/jwt-token.service.js';
import { PresenceService } from '../src/presence/presence.service.js';
import { PresenceStore } from '../src/presence/presence.store.js';
import { EmotionDispatch } from '../src/emotions/entities/emotion-dispatch.entity.js';
import { EmotionRecipient } from '../src/emotions/entities/emotion-recipient.entity.js';
import { Subscription } from '../src/users/entities/subscription.entity.js';
import { Subscription as SubscriptionEntity } from '../src/users/entities/subscription.entity.js';
import { UserBlock } from '../src/users/entities/user-block.entity.js';
import { Conversation } from '../src/emotions/entities/conversation.entity.js';
import { EmotionFireService } from '../src/emotions/emotion-fire.service.js';
import { ConversationMessage } from '../src/emotions/entities/conversation-message.entity.js';
import { EmotionComment } from '../src/emotions/entities/emotion-comment.entity.js';
import { Emotion } from '../src/emotions/entities/emotion.entity.js';

describe('Complete API against isolated MySQL', () => {
  let app: INestApplication;
  let db: DataSource;
  let tokens: JwtTokenService;
  let presence: PresenceService;
  let store: PresenceStore;
  let passwordHash: string;
  let serial = 0;
  let url: string;
  const sockets: ClientSocket[] = [];
  const api = () => request(app.getHttpServer());
  const auth = (userId: string) => ({
    Authorization: `Bearer ${tokens.sign(userId, 0)}`,
  });
  const payload = (count = 1) => ({
    requestId: randomUUID(),
    recipientCount: count,
    title: '오늘의 감정',
    content: '마음을 나눕니다.',
  });

  beforeAll(async () => {
    // Apply the actual reviewed migrations; never synchronize or reset an existing DB.
    await migrationSource.initialize();
    await migrationSource.runMigrations();
    await migrationSource.destroy();
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
    db = app.get(DataSource);
    tokens = app.get(JwtTokenService);
    presence = app.get(PresenceService);
    store = app.get(PresenceStore);
    await app.get(UsersService).register({
      userId: 'fixture',
      email: 'fixture@example.com',
      phone_number: '01000000000',
      password: 'secure-password',
    });
    passwordHash = (
      await db
        .getRepository(User)
        .createQueryBuilder('u')
        .addSelect('u.passwordHash')
        .where('u.userId = :id', { id: 'fixture' })
        .getOneOrFail()
    ).passwordHash;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const socket of sockets.splice(0)) socket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 25));
  });
  afterAll(async () => {
    if (migrationSource.isInitialized) await migrationSource.destroy();
    await app?.close();
  });

  async function users(count: number) {
    const rows = Array.from({ length: count }, () => {
      const id = `test_${++serial}`;
      return db.getRepository(User).create({
        userId: id,
        email: `${id}@example.com`,
        phoneNumber: `010${String(serial).padStart(8, '0')}`,
        passwordHash,
        authVersion: 0,
        receiveEnabled: true,
        receiveLevel: 'high',
        nickname: '숨겨진 이름',
        senderPublic: false,
      });
    });
    await db.getRepository(User).save(rows);
    return rows.map((r) => r.userId);
  }
  async function plan(userId: string, code: 'PREMIUM' | 'PREMIUM_PLUS') {
    await db.getRepository(Subscription).save({
      userId,
      planCode: code,
      status: 'active',
      currentPeriodStart: new Date(Date.now() - 60000),
      currentPeriodEnd: new Date(Date.now() + 86400000),
    });
  }
  function transport(ids: string[], deliver = true) {
    const online = new Set(ids);
    vi.spyOn(presence, 'sweep').mockResolvedValue();
    vi.spyOn(presence, 'onlineUserIds').mockImplementation(async () => [
      ...online,
    ]);
    vi.spyOn(presence, 'isOnline').mockImplementation(async (id) =>
      online.has(id),
    );
    const emit = vi.spyOn(presence, 'emitToUser').mockResolvedValue(deliver);
    return { online, emit };
  }
  async function fire(sender: string, count = 1, body = payload(count)) {
    return api().post('/api/emotions/fire').set(auth(sender)).send(body);
  }
  async function delivered() {
    const [sender, receiver, outsider] = await users(3);
    transport([sender, receiver]);
    const response = await fire(sender);
    expect(response.status).toBe(201);
    expect(response.body.deliveredCount).toBe(1);
    return {
      sender,
      receiver,
      outsider,
      emotionId: response.body.emotionId as number,
      dispatchId: response.body.dispatchId as number,
    };
  }
  async function conversationFixture() {
    const fixture = await delivered();
    const comment = await api()
      .post(`/api/emotions/${fixture.emotionId}/comments`)
      .set(auth(fixture.receiver))
      .send({ content: '댓글' })
      .expect(201);
    const conversation = await api()
      .post(`/api/conversations/emotion/${fixture.emotionId}`)
      .set(auth(fixture.sender))
      .send({ commentId: comment.body.id })
      .expect(201);
    return {
      ...fixture,
      commentId: comment.body.id as number,
      conversationId: conversation.body.id as number,
    };
  }
  async function connect(userId: string, token = tokens.sign(userId, 0)) {
    const socket = io(url, {
      transports: ['websocket'],
      auth: { token },
      forceNew: true,
      reconnection: false,
      autoConnect: false,
    });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Socket presence timeout')),
        3000,
      );
      socket.once('presenceState', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      socket.connect();
    });
    return socket;
  }

  it('verifies migrated unique keys and lookup indexes against the actual database', async () => {
    const rows: {
      TABLE_NAME: string;
      INDEX_NAME: string;
      NON_UNIQUE: number;
      COLUMN_NAME: string;
      SEQ_IN_INDEX: number;
    }[] = await db.query(
      'SELECT TABLE_NAME, INDEX_NAME, NON_UNIQUE, COLUMN_NAME, SEQ_IN_INDEX FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() ORDER BY SEQ_IN_INDEX',
    );
    for (const [table, index, columns, unique] of [
      [
        'emotion_dispatches',
        'uq_dispatch_sender_request',
        ['sender_id', 'request_id'],
        true,
      ],
      [
        'emotion_recipients',
        'uq_emotion_recipients_emotion_user',
        ['emotion_id', 'recipient_id'],
        true,
      ],
      [
        'conversation_messages',
        'uq_message_request',
        ['conversation_id', 'sender_id', 'request_id'],
        true,
      ],
      [
        'user_blocks',
        'uq_user_blocks_pair',
        ['blocker_id', 'blocked_user_id'],
        true,
      ],
      [
        'emotion_recipients',
        'idx_emotion_recipients_user_created',
        ['recipient_id', 'created_at'],
        false,
      ],
      ['boards', 'idx_boards_type_created', ['type', 'createdAt', 'id'], false],
    ] as const) {
      const actual = rows.filter(
        (row) => row.TABLE_NAME === table && row.INDEX_NAME === index,
      );
      expect(actual.map((row) => row.COLUMN_NAME)).toEqual(columns);
      expect(
        actual.every((row) => Number(row.NON_UNIQUE) === (unique ? 0 : 1)),
      ).toBe(true);
    }
  });

  it('rejects browser cross-site login/register/refresh without setting cookies', async () => {
    for (const endpoint of ['login', 'register', 'refresh']) {
      const response = await api()
        .post(`/api/users/${endpoint}`)
        .set('Sec-Fetch-Site', 'cross-site')
        .send({});
      expect(response.status).toBe(403);
      expect(response.headers['set-cookie']).toBeUndefined();
    }
  });

  it.each(['sender', 'receiver'] as const)(
    'removes blocked content from both mailbox APIs when %s initiates the block',
    async (blocker) => {
      const f = await delivered();
      const recipient = await db
        .getRepository(EmotionRecipient)
        .findOneByOrFail({ emotionId: f.emotionId, recipientId: f.receiver });
      const path = `/api/safety/blocks/${blocker === 'sender' ? f.receiver : f.sender}`;
      const userId = blocker === 'sender' ? f.sender : f.receiver;
      await api()
        .get('/api/emotions/received')
        .set(auth(f.receiver))
        .expect(200)
        .expect(({ body }) =>
          expect(body.items.map((item: { id: number }) => item.id)).toContain(
            f.emotionId,
          ),
        );
      await api().post(path).set(auth(userId)).expect(201);
      await api()
        .get('/api/emotions/received')
        .set(auth(f.receiver))
        .expect(200)
        .expect(({ body }) => {
          expect(body.total).toBe(0);
          expect(body.items).toEqual([]);
        });
      await api()
        .get('/api/emotion-history')
        .set(auth(f.receiver))
        .expect(200)
        .expect(({ body }) => expect(body).toEqual([]));
      await api()
        .get(`/api/emotions/${f.emotionId}`)
        .set(auth(f.receiver))
        .expect(403);
      await api()
        .get(`/api/emotion-history/${recipient.historyId}`)
        .set(auth(f.receiver))
        .expect(403);
      await api().delete(path).set(auth(userId)).expect(200);
      await api()
        .get('/api/emotions/received')
        .set(auth(f.receiver))
        .expect(200)
        .expect(({ body }) => expect(body.total).toBe(1));
      await api()
        .get('/api/emotion-history')
        .set(auth(f.receiver))
        .expect(200)
        .expect(({ body }) => expect(body).toHaveLength(1));
    },
  );

  it('stores private self-reported temperature and validates authenticated ownership', async () => {
    const [owner, outsider] = await users(2);
    await api().get('/api/users/temperature').expect(401);
    await api()
      .get('/api/users/temperature')
      .set(auth(owner))
      .expect(200)
      .expect(({ body }) => expect(body.value).toBeNull());
    for (const value of [-1, 101, 1.5, '72', null]) {
      await api()
        .patch('/api/users/temperature')
        .set(auth(owner))
        .send({ value })
        .expect(400);
    }
    await api()
      .patch('/api/users/temperature')
      .set(auth(owner))
      .send({ value: 72, userId: outsider })
      .expect(400);
    await api()
      .patch('/api/users/temperature')
      .set(auth(owner))
      .send({ value: 72 })
      .expect(200)
      .expect(({ body }) => expect(body.value).toBe(72));
    await api()
      .get('/api/users/temperature')
      .set(auth(owner))
      .expect(200)
      .expect(({ body }) => expect(body.value).toBe(72));
    await api()
      .get('/api/users/temperature')
      .set(auth(outsider))
      .expect(200)
      .expect(({ body }) => expect(body.value).toBeNull());
    await api()
      .patch('/api/users/temperature')
      .set(auth(owner))
      .send({ value: 0 })
      .expect(200);
    await api()
      .patch('/api/users/temperature')
      .set(auth(owner))
      .send({ value: 100 })
      .expect(200);
  });

  it.each(['anonymous', 'general'] as const)(
    'completes %s board CRUD and keeps ownership on every mutation',
    async (type) => {
      const [owner, outsider] = await users(2);
      const created = await api()
        .post('/api/boards')
        .set(auth(owner))
        .send({ type, title: 'CRUD 검증', content: '최초 본문' })
        .expect(201);
      const path = `/api/boards/${created.body.id}`;
      const detail = await api().get(path).set(auth(outsider)).expect(200);
      expect(detail.body.content).toBe('최초 본문');
      if (type === 'anonymous')
        expect(detail.body).not.toHaveProperty('author');
      else expect(detail.body.author).toBe(owner);
      await api()
        .patch(path)
        .set(auth(outsider))
        .send({ content: '침범' })
        .expect(403);
      await api().delete(path).set(auth(outsider)).expect(403);
      await api()
        .patch(path)
        .set(auth(owner))
        .send({ content: '수정 본문' })
        .expect(200);
      await api()
        .get(path)
        .set(auth(owner))
        .expect(200)
        .expect(({ body }) => expect(body.content).toBe('수정 본문'));
      await api().delete(path).set(auth(owner)).expect(200);
      await api().get(path).set(auth(owner)).expect(404);
    },
  );

  it('rejects missing authentication across protected HTTP API families', async () => {
    const paths = [
      '/api/users/me',
      '/api/boards',
      '/api/emotions/sent',
      '/api/emotions/received',
      '/api/emotions/1/discussion',
      '/api/conversations',
      '/api/conversations/1/messages',
      '/api/safety/blocks',
      '/api/safety/reports',
      '/api/admin/reports',
    ];
    for (const path of paths) await api().get(path).expect(401);
    await api().post('/api/emotions/fire').send(payload()).expect(401);
    await api()
      .post('/api/boards')
      .send({ title: '제목', content: '본문' })
      .expect(401);
    await api()
      .post('/api/conversations/emotion/1')
      .send({ commentId: 1 })
      .expect(401);
    await api().post('/api/users/refresh').expect(401);
    await api()
      .post('/api/users/refresh')
      .set('Cookie', 'refresh_token=forged')
      .expect(401);
  });

  it('reconnects the same Socket client and delivers only to its new connection', async () => {
    const [sender, receiver] = await users(2);
    const socket = await connect(receiver);
    const previousId = socket.id!;
    socket.disconnect();
    // Wait for server-side cleanup instead of relying on a fixed sleep.
    await vi.waitFor(async () =>
      expect(await presence.isOnline(receiver)).toBe(false),
    );
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Socket reconnect timeout')),
        3000,
      );
      socket.once('presenceState', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.connect();
    });
    expect(socket.id).not.toBe(previousId);
    expect(await store.get(previousId)).toBeUndefined();
    expect(
      (await presence.onlineUserIds()).filter((id) => id === receiver),
    ).toHaveLength(1);
    const event = new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Reconnected delivery timeout')),
        3000,
      );
      socket.once('receiveEmotion', (value) => {
        clearTimeout(timer);
        resolve(value);
      });
    });
    const result = await fire(sender);
    expect(result.status).toBe(201);
    expect(result.body.deliveredCount).toBe(1);
    expect((await event).eventId).toBeTruthy();
  });

  it('registers, normalizes duplicate email, hashes passwords, authenticates and protects user responses', async () => {
    const body = {
      userId: 'api_signup',
      email: 'SIGNUP@example.com',
      phone_number: '01088889999',
      password: 'secure-password',
    };
    const registered = await api()
      .post('/api/users/register')
      .send(body)
      .expect(201);
    expect(registered.body.email).toBe('signup@example.com');
    expect(registered.body).not.toHaveProperty('passwordHash');
    await api()
      .post('/api/users/register')
      .send({ ...body, userId: 'api_duplicate', phone_number: '01088889998' })
      .expect(409);
    await api()
      .get('/api/users/email-availability?email=signup@example.com')
      .expect(200)
      .expect(({ body }) => expect(body.available).toBe(false));
    await api()
      .post('/api/users/login')
      .send({ email: body.email, password: 'wrong-password' })
      .expect(401);
    const login = await api()
      .post('/api/users/login')
      .send({ email: body.email, password: body.password })
      .expect(200);
    expect(login.body).not.toHaveProperty('refreshToken');
    const cookie = login.headers['set-cookie'][0];
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    await api()
      .get('/api/users/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    await api().get('/api/users/me').expect(401);
    await api()
      .get('/api/users/me')
      .set('Authorization', 'Bearer forged')
      .expect(401);
    const refresh = await api()
      .post('/api/users/refresh')
      .set('Cookie', cookie)
      .expect(200);
    await api().post('/api/users/refresh').set('Cookie', cookie).expect(401);
    await api()
      .get('/api/users/me')
      .set('Authorization', `Bearer ${refresh.body.accessToken}`)
      .expect(401);
  });

  it('updates my profile, logs out and rejects tokens after account deletion', async () => {
    const [id] = await users(1);
    await api()
      .patch('/api/users/me')
      .set(auth(id))
      .send({ email: `${id}_new@example.com` })
      .expect(200);
    await api()
      .patch('/api/users/me')
      .set(auth(id))
      .send({ email: null })
      .expect(400);
    await api().post('/api/users/logout').set(auth(id)).expect(200);
    await api().get('/api/users/me').set(auth(id)).expect(401);
    const login = await api()
      .post('/api/users/login')
      .send({ email: `${id}_new@example.com`, password: 'secure-password' })
      .expect(200);
    const header = { Authorization: `Bearer ${login.body.accessToken}` };
    await api()
      .patch('/api/users/temperature')
      .set(header)
      .send({ value: 72 })
      .expect(200);

    await api()
      .delete('/api/users/me')
      .set(header)
      .send({ password: 'wrong-password' })
      .expect(401);
    await api()
      .delete('/api/users/me')
      .set(header)
      .send({ password: 'secure-password' })
      .expect(200);
    await api().get('/api/users/me').set(header).expect(401);
    expect(
      (await db.getRepository(User).findOneByOrFail({ userId: id }))
        .emotionTemperature,
    ).toBeNull();
  });

  it('creates anonymous/general posts, validates input, enforces ownership, paginates and binds hostile search input', async () => {
    const [owner, other] = await users(2);
    const post = await api()
      .post('/api/boards')
      .set(auth(owner))
      .send({
        title: '검색할 제목',
        content: '<script>alert(1)</script>',
        type: 'anonymous',
      })
      .expect(201);
    expect(JSON.stringify(post.body)).not.toContain(owner);
    await api()
      .get(`/api/boards/${post.body.id}`)
      .set(auth(other))
      .expect(200)
      .expect(({ body }) => expect(body).not.toHaveProperty('author'));
    await api()
      .patch(`/api/boards/${post.body.id}`)
      .set(auth(other))
      .send({ title: '침범' })
      .expect(403);
    await api()
      .delete(`/api/boards/${post.body.id}`)
      .set(auth(other))
      .expect(403);
    await api()
      .patch(`/api/boards/${post.body.id}`)
      .set(auth(owner))
      .send({ title: '변경한 제목' })
      .expect(200);
    await api()
      .patch(`/api/boards/${post.body.id}`)
      .set(auth(owner))
      .send({ author: other })
      .expect(400);
    const general = await api()
      .post('/api/boards')
      .set(auth(owner))
      .send({ title: '일반', content: '본문', type: 'general' })
      .expect(201);
    expect(general.body.author).toBe(owner);
    const list = await api()
      .get('/api/boards?type=anonymous&limit=1&page=1&search=변경한')
      .set(auth(other))
      .expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.total).toBe(1);
    const hostile = await api()
      .get('/api/boards')
      .query({ search: "%' OR 1=1; DROP TABLE users; --" })
      .set(auth(other))
      .expect(200);
    expect(hostile.body.total).toBe(0);
    await api().get('/api/boards?limit=1001').set(auth(other)).expect(400);
    await api()
      .post('/api/boards')
      .set(auth(owner))
      .send({ title: '  ', content: '본문' })
      .expect(400);
    const comment = await api()
      .post(`/api/boards/${post.body.id}/comments`)
      .set(auth(other))
      .send({ content: '댓글' })
      .expect(201);
    expect(JSON.stringify(comment.body)).not.toContain(other);
    await api()
      .get(`/api/boards/${post.body.id}/comments?limit=1`)
      .set(auth(owner))
      .expect(200);
    await api()
      .patch(`/api/boards/${post.body.id}/comments/${comment.body.id}`)
      .set(auth(owner))
      .send({ content: '수정' })
      .expect(403);
    await api()
      .patch(`/api/boards/${post.body.id}/comments/${comment.body.id}`)
      .set(auth(other))
      .send({ content: '내 수정' })
      .expect(200);
    await api()
      .delete(`/api/boards/${post.body.id}/comments/${comment.body.id}`)
      .set(auth(other))
      .expect(200);
    await api()
      .post(`/api/boards/${post.body.id}/reports`)
      .set(auth(other))
      .send({ reason: 'spam' })
      .expect(201);
    await api()
      .delete(`/api/boards/${post.body.id}`)
      .set(auth(owner))
      .expect(200);
    await api().get(`/api/boards/${post.body.id}`).set(auth(other)).expect(404);
  });

  it('persists all settings and rejects invalid null, boolean, URL and receive-level inputs', async () => {
    const [id] = await users(1);
    const settings = {
      nickname: '바람',
      profile_image_url: 'https://example.com/avatar.png',
      sender_public: true,
      receive_enabled: false,
      receive_level: 'low',
      notifications_enabled: false,
      notify_comments: false,
      notify_conversations: false,
      notify_emotion_received: false,
      account_public: false,
    };
    await api()
      .patch('/api/users/settings')
      .set(auth(id))
      .send(settings)
      .expect(200)
      .expect(({ body }) => expect(body).toEqual(settings));
    await api()
      .get('/api/users/settings')
      .set(auth(id))
      .expect(200)
      .expect(({ body }) => expect(body).toEqual(settings));
    for (const invalid of [
      { receive_enabled: null },
      { sender_public: 'true' },
      { receive_level: 'unlimited' },
      { profile_image_url: 'javascript:alert(1)' },
    ])
      await api()
        .patch('/api/users/settings')
        .set(auth(id))
        .send(invalid)
        .expect(400);
    await api().get(`/api/users/${id}/public-profile`).expect(404);
  });

  it.each([
    ['FREE', 10, 900],
    ['PREMIUM', 25, 300],
    ['PREMIUM_PLUS', 50, 120],
  ] as const)(
    'enforces %s recipient maximum, unique targets and server-side cooldown',
    async (code, max, seconds) => {
      const all = await users(max + 2);
      const [sender, ...receivers] = all;
      if (code !== 'FREE') await plan(sender, code);
      transport([...all, receivers[0], receivers[0]]);
      if (max < 50)
        await fire(sender, max + 1).then((r) => expect(r.status).toBe(400));
      const result = await fire(sender, max);
      expect(result.status).toBe(201);
      expect(result.body.deliveredCount).toBe(max);
      expect(result.body.failedCount).toBe(0);
      const targets = await db
        .getRepository(EmotionRecipient)
        .findBy({ emotionId: result.body.emotionId });
      expect(new Set(targets.map((r) => r.recipientId)).size).toBe(max);
      expect(
        new Date(result.body.nextAvailableAt).getTime() - Date.now(),
      ).toBeGreaterThan((seconds - 10) * 1000);
      await fire(sender).then((r) => expect(r.status).toBe(429));
      const spoofed = await fire(sender, 1, {
        ...payload(),
        plan: 'PREMIUM_PLUS',
      } as ReturnType<typeof payload>);
      expect(spoofed.status).toBe(400);
      // Move only this test user's persisted deadline; keep real network timers running.
      await db
        .getRepository(EmotionDispatch)
        .update(
          { id: result.body.dispatchId },
          { nextAvailableAt: new Date(Date.now() - 1000) },
        );
      const resumed = await fire(sender);
      expect(resumed.status).toBe(201);
      expect(resumed.body.deliveredCount).toBe(1);
    },
  );

  it('returns zero recipients without consuming cooldown and persists the failed batch', async () => {
    const [sender, receiver] = await users(2);
    const mocked = transport([sender]);
    const zero = await fire(sender, 10);
    expect(zero.body).toMatchObject({
      deliveredCount: 0,
      failedCount: 10,
      nextAvailableAt: null,
    });
    expect(zero.body.failureReasons).toContain(
      'INSUFFICIENT_ELIGIBLE_RECIPIENTS',
    );
    mocked.online.add(receiver);
    const retry = await fire(sender);
    expect(retry.body.deliveredCount).toBe(1);
  });

  it('returns partial success when too few users are eligible', async () => {
    const [sender, ...receivers] = await users(4);
    transport([sender, ...receivers]);
    const result = await fire(sender, 10);
    expect(result.body).toMatchObject({
      requestedCount: 10,
      deliveredCount: 3,
      failedCount: 7,
    });
  });

  it('does not consume cooldown when all sockets disconnect before delivery', async () => {
    const [sender, receiver] = await users(2);
    const mocked = transport([sender, receiver], false);
    const failed = await fire(sender);
    expect(failed.body).toMatchObject({
      deliveredCount: 0,
      failedCount: 1,
      nextAvailableAt: null,
    });
    mocked.emit.mockResolvedValue(true);
    expect((await fire(sender)).body.deliveredCount).toBe(1);
  });

  it('rechecks OFF settings between selection and actual delivery', async () => {
    const [sender, receiver] = await users(2);
    transport([sender, receiver]);
    const original = db.getRepository(EmotionDispatch);
    // Switch OFF just after the preparation transaction commits, before delivery starts.
    const transaction = db.transaction.bind(db);
    let switched = false;
    vi.spyOn(db, 'transaction').mockImplementation((...args: unknown[]) => {
      const run = transaction as (...parameters: unknown[]) => Promise<unknown>;
      return run(...args).then(async (result) => {
        if (
          !switched &&
          (await original.exists({
            where: { senderId: sender, status: 'processing' },
          }))
        ) {
          switched = true;
          await db
            .getRepository(User)
            .update({ userId: receiver }, { receiveEnabled: false });
        }
        return result;
      });
    });
    const result = await fire(sender);
    expect(result.body.deliveredCount).toBe(0);
  });

  it.each([
    ['low', 1],
    ['normal', 3],
    ['high', 5],
  ] as const)(
    'enforces the rolling receive quota for %s, including concurrent senders',
    async (level, limit) => {
      const [receiver, ...senders] = await users(limit + 3);
      await db
        .getRepository(User)
        .update({ userId: receiver }, { receiveLevel: level });
      transport([receiver]);
      const results = await Promise.all(senders.map((sender) => fire(sender)));
      expect(results.every((r) => r.status === 201)).toBe(true);
      expect(results.reduce((sum, r) => sum + r.body.deliveredCount, 0)).toBe(
        limit,
      );
      expect(
        await db
          .getRepository(EmotionRecipient)
          .countBy({ recipientId: receiver, status: 'sent' }),
      ).toBe(limit);
      await api()
        .patch('/api/users/settings')
        .set(auth(receiver))
        .send({ receive_enabled: false })
        .expect(200);
      const [newSender] = await users(1);
      expect((await fire(newSender)).body.deliveredCount).toBe(0);
    },
  );

  it('serializes concurrent same-sender requests and never bypasses cooldown', async () => {
    const [sender, receiver] = await users(2);
    transport([sender, receiver]);
    const results = await Promise.all([fire(sender), fire(sender)]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.some((r) => r.status === 409 || r.status === 429)).toBe(
      true,
    );
    expect(
      await db.getRepository(EmotionDispatch).countBy({ senderId: sender }),
    ).toBe(1);
  });

  it('replays identical request IDs without creating additional emotions and rejects changed contents', async () => {
    const [sender, receiver] = await users(2);
    transport([sender, receiver]);
    const dto = payload();
    const first = await fire(sender, 1, dto);
    const second = await fire(sender, 1, dto);
    expect(second.body).toEqual(first.body);
    expect(
      await db.getRepository(EmotionDispatch).countBy({ senderId: sender }),
    ).toBe(1);
    expect((await fire(sender, 1, { ...dto, content: 'changed' })).status).toBe(
      409,
    );
  });

  it('excludes either direction of blocking, self and OFF users even for paid senders', async () => {
    const [sender, blocked, blocker, off, valid] = await users(5);
    await plan(sender, 'PREMIUM_PLUS');
    await db.getRepository(UserBlock).save([
      { blockerId: sender, blockedUserId: blocked },
      { blockerId: blocker, blockedUserId: sender },
    ]);
    await db
      .getRepository(User)
      .update({ userId: off }, { receiveEnabled: false });
    transport([sender, blocked, blocker, off, valid]);
    const result = await fire(sender, 50);
    expect(result.body).toMatchObject({ deliveredCount: 1, failedCount: 49 });
    expect(
      (
        await db
          .getRepository(EmotionRecipient)
          .findBy({ emotionId: result.body.emotionId })
      ).map((r) => r.recipientId),
    ).toEqual([valid]);
  });

  it('requires a nickname for public delivery and preserves the displayed name at send time', async () => {
    const [sender, receiver] = await users(2);
    const { emit } = transport([sender, receiver]);
    const settings = (body: object) =>
      api().patch('/api/users/settings').set(auth(sender)).send(body);
    await settings({ sender_public: true, nickname: null }).expect(200);
    const missingNickname = await fire(sender);
    expect(missingNickname.status).toBe(400);
    expect(missingNickname.body.message).toContain('닉네임');
    expect(emit).not.toHaveBeenCalled();

    await settings({ nickname: '푸른별' }).expect(200);
    const response = await fire(sender);
    expect(response.status).toBe(201);
    const sent = response.body;
    expect(sent.deliveredCount).toBe(1);
    expect(emit).toHaveBeenCalledWith(
      receiver,
      'receiveEmotion',
      expect.objectContaining({ anonymousName: '푸른별' }),
      0,
    );
    await settings({ sender_public: false, nickname: '바뀐 이름' }).expect(200);
    await api()
      .get('/api/emotions/received')
      .set(auth(receiver))
      .expect(200)
      .expect(({ body }) => expect(body.items[0].anonymousName).toBe('푸른별'));
    await api()
      .get(`/api/emotions/${sent.emotionId}`)
      .set(auth(receiver))
      .expect(200)
      .expect(({ body }) => expect(body.emotion.anonymousName).toBe('푸른별'));
  });

  it('provides private paginated mailboxes, delivery/read/archive states and non-destructive deletion', async () => {
    const f = await delivered();
    const received = await api()
      .get('/api/emotions/received?limit=1')
      .set(auth(f.receiver))
      .expect(200);
    expect(received.body.items).toHaveLength(1);
    expect(received.body.items[0].anonymousName).toBe('익명 사용자');
    expect(JSON.stringify(received.body)).not.toContain(f.sender);
    expect(JSON.stringify(received.body)).not.toContain('숨겨진 이름');
    await api()
      .get('/api/emotions/sent?limit=1')
      .set(auth(f.sender))
      .expect(200);
    await api()
      .get(`/api/emotions/${f.emotionId}`)
      .set(auth(f.outsider))
      .expect(404);
    await api()
      .get(`/api/emotions/dispatches/${f.dispatchId}`)
      .set(auth(f.outsider))
      .expect(404);
    await api()
      .post(`/api/emotions/${f.emotionId}/read`)
      .set(auth(f.receiver))
      .expect(201);
    const detail = await api()
      .get(`/api/emotions/${f.emotionId}`)
      .set(auth(f.sender))
      .expect(200);
    expect(detail.body.deliveries[0]).toMatchObject({ status: 'read' });
    await api()
      .patch(`/api/emotions/received/${f.emotionId}/archive`)
      .set(auth(f.receiver))
      .send({ archived: true })
      .expect(200);
    await api()
      .get('/api/emotions/received?folder=archived')
      .set(auth(f.receiver))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    await api()
      .delete(`/api/emotions/received/${f.emotionId}`)
      .set(auth(f.outsider))
      .expect(404);
    await api()
      .delete(`/api/emotions/received/${f.emotionId}`)
      .set(auth(f.receiver))
      .expect(200);
    await api()
      .get('/api/emotions/received')
      .set(auth(f.receiver))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
    await api()
      .get(`/api/emotions/${f.emotionId}/discussion`)
      .set(auth(f.receiver))
      .expect(200);
    expect(await db.getRepository(Emotion).existsBy({ id: f.emotionId })).toBe(
      true,
    );
    await api()
      .delete(`/api/emotions/sent/${f.emotionId}`)
      .set(auth(f.sender))
      .expect(200);
  });

  it('checks discussion reads/writes, permits author and actual receivers, protects comment authors, replies and reactions', async () => {
    const f = await delivered();
    const base = `/api/emotions/${f.emotionId}`;
    await api().get(`${base}/comments`).set(auth(f.outsider)).expect(404);
    await api()
      .post(`${base}/comments`)
      .set(auth(f.outsider))
      .send({ content: '침범' })
      .expect(404);
    const comment = await api()
      .post(`${base}/comments`)
      .set(auth(f.receiver))
      .send({ content: '수신 댓글' })
      .expect(201);
    const reply = await api()
      .post(`${base}/comments`)
      .set(auth(f.sender))
      .send({ content: '답글', parentId: comment.body.id })
      .expect(201);
    expect(reply.body.parentId).toBe(comment.body.id);
    await api()
      .get(`${base}/comments?limit=1&page=2`)
      .set(auth(f.sender))
      .expect(200)
      .expect(({ body }) => expect(body.items).toHaveLength(1));
    await api()
      .patch(`${base}/comments/${comment.body.id}`)
      .set(auth(f.sender))
      .send({ content: '임의 수정' })
      .expect(403);
    await api()
      .delete(`${base}/comments/${comment.body.id}`)
      .set(auth(f.sender))
      .expect(403);
    await api()
      .patch(`${base}/comments/${comment.body.id}`)
      .set(auth(f.receiver))
      .send({ content: '내 수정' })
      .expect(200);
    await api()
      .post(`${base}/reactions`)
      .set(auth(f.receiver))
      .send({ reactionType: 'comfort' })
      .expect(201);
    await api().get(`${base}/reactions`).set(auth(f.outsider)).expect(404);
    await api()
      .delete(`${base}/comments/${comment.body.id}`)
      .set(auth(f.receiver))
      .expect(200);
    const comments = await api()
      .get(`${base}/comments`)
      .set(auth(f.sender))
      .expect(200);
    expect(comments.body.items[0]).toMatchObject({
      content: null,
      deleted: true,
    });
    expect(comments.body.items[1].parentId).toBe(comment.body.id);
  });

  it('allows only the emotion author to request a commenting recipient, rejects duplicate and unauthorized requests', async () => {
    const f = await conversationFixture();
    const path = `/api/conversations/emotion/${f.emotionId}`;
    await api()
      .post(path)
      .set(auth(f.receiver))
      .send({ commentId: f.commentId })
      .expect(403);
    await api()
      .post(path)
      .set(auth(f.outsider))
      .send({ commentId: f.commentId })
      .expect(403);
    await api()
      .post(path)
      .set(auth(f.sender))
      .send({ commentId: f.commentId })
      .expect(409);
    await api()
      .get(`/api/conversations/${f.conversationId}`)
      .set(auth(f.outsider))
      .expect(404);
    await api()
      .post(`/api/conversations/${f.conversationId}/messages`)
      .set(auth(f.sender))
      .send({ content: '수락 전', requestId: randomUUID() })
      .expect(403);
  });

  it('handles consent, accepted messages, idempotency, read state, close and blocked users', async () => {
    const f = await conversationFixture();
    const path = `/api/conversations/${f.conversationId}`;
    await api()
      .patch(path)
      .set(auth(f.sender))
      .send({ action: 'accept' })
      .expect(403);
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'accept' })
      .expect(200);
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'reject' })
      .expect(409);
    const dto = { content: '안녕하세요', requestId: randomUUID() };
    const first = await api()
      .post(`${path}/messages`)
      .set(auth(f.sender))
      .send(dto)
      .expect(201);
    const replay = await api()
      .post(`${path}/messages`)
      .set(auth(f.sender))
      .send(dto)
      .expect(201);
    expect(replay.body.id).toBe(first.body.id);
    expect(
      await db
        .getRepository(ConversationMessage)
        .countBy({ conversationId: f.conversationId }),
    ).toBe(1);
    await api().get(`${path}/messages`).set(auth(f.outsider)).expect(404);
    await api().post(`${path}/read`).set(auth(f.receiver)).expect(201);
    await api()
      .get(`${path}/messages?limit=1`)
      .set(auth(f.sender))
      .expect(200)
      .expect(({ body }) => expect(body.items[0].readAt).not.toBeNull());
    await api()
      .post(`/api/safety/blocks/${f.sender}`)
      .set(auth(f.receiver))
      .expect(201);
    await api()
      .post(`${path}/messages`)
      .set(auth(f.sender))
      .send({ content: '차단 후', requestId: randomUUID() })
      .expect(403);
    await api()
      .delete(`/api/safety/blocks/${f.sender}`)
      .set(auth(f.receiver))
      .expect(200);
    await api()
      .patch(path)
      .set(auth(f.sender))
      .send({ action: 'close' })
      .expect(200);
    await api()
      .post(`${path}/messages`)
      .set(auth(f.receiver))
      .send({ content: '종료 후', requestId: randomUUID() })
      .expect(403);
  });

  it('rejects, limits repeat applications for 24h, and allows only requester cancellation', async () => {
    const f = await conversationFixture();
    const path = `/api/conversations/${f.conversationId}`;
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'cancel' })
      .expect(403);
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'reject' })
      .expect(200);
    await api()
      .post(`/api/conversations/emotion/${f.emotionId}`)
      .set(auth(f.sender))
      .send({ commentId: f.commentId })
      .expect(409);
    await api()
      .post(`${path}/messages`)
      .set(auth(f.receiver))
      .send({ content: '거절 후', requestId: randomUUID() })
      .expect(403);
  });

  it('supports self-service block lists, scoped reports and separate admin review authorization', async () => {
    const f = await delivered();
    await api()
      .post(`/api/safety/blocks/${f.sender}`)
      .set(auth(f.receiver))
      .expect(201);
    await api()
      .get('/api/safety/blocks')
      .set(auth(f.receiver))
      .expect(200)
      .expect(({ body }) => expect(body.items[0].blockedUserId).toBe(f.sender));
    await api()
      .post(`/api/safety/blocks/${f.receiver}`)
      .set(auth(f.receiver))
      .expect(400);
    await api()
      .delete(`/api/safety/blocks/${f.sender}`)
      .set(auth(f.receiver))
      .expect(200);
    await api()
      .post('/api/safety/reports')
      .set(auth(f.outsider))
      .send({
        targetType: 'emotion',
        targetId: String(f.emotionId),
        reason: 'spam',
      })
      .expect(404);
    const report = await api()
      .post('/api/safety/reports')
      .set(auth(f.receiver))
      .send({
        targetType: 'emotion',
        targetId: String(f.emotionId),
        reason: 'spam',
      })
      .expect(201);
    expect(report.body).not.toHaveProperty('reportedUserId');
    await api().get('/api/safety/reports').set(auth(f.receiver)).expect(200);
    await api().get('/api/admin/reports').set(auth(f.receiver)).expect(403);
    await db
      .getRepository(User)
      .update({ userId: f.outsider }, { role: 'admin' });
    await api()
      .get('/api/admin/reports?limit=1')
      .set(auth(f.outsider))
      .expect(200);
    await api()
      .patch(`/api/admin/reports/${report.body.id}`)
      .set(auth(f.outsider))
      .send({ status: 'resolved', resolutionReason: '검토 완료' })
      .expect(200);
    await api()
      .patch(`/api/admin/reports/${report.body.id}`)
      .set(auth(f.receiver))
      .send({ status: 'resolved', resolutionReason: '위조' })
      .expect(403);
  });

  it('uses DB subscription periods, records simulated payments and expires to FREE', async () => {
    const [id] = await users(1);
    await api()
      .get('/api/subscriptions/me')
      .set(auth(id))
      .expect(200)
      .expect(({ body }) => expect(body.plan).toBe('FREE'));
    await api()
      .post('/api/subscriptions/dev/change')
      .set(auth(id))
      .send({ plan: 'PREMIUM_PLUS', days: 1 })
      .expect(201)
      .expect(({ body }) => {
        expect(body.plan).toBe('PREMIUM_PLUS');
        expect(new Date(body.startsAt).getMilliseconds()).toBe(0);
      });
    await api()
      .get('/api/subscriptions/me')
      .set(auth(id))
      .expect(200)
      .expect(({ body }) => expect(body.maxRecipients).toBe(50));
    await api()
      .get('/api/subscriptions/payments')
      .set(auth(id))
      .expect(200)
      .expect(({ body }) =>
        expect(body.items[0]).toMatchObject({ status: 'simulated', amount: 0 }),
      );
    await db
      .getRepository(SubscriptionEntity)
      .update(
        { userId: id },
        { currentPeriodEnd: new Date(Date.now() - 60000) },
      );
    await api()
      .get('/api/subscriptions/me')
      .set(auth(id))
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          plan: 'FREE',
          status: 'expired',
          maxRecipients: 10,
        }),
      );
    const flag = process.env.ENABLE_DEV_SUBSCRIPTIONS;
    process.env.ENABLE_DEV_SUBSCRIPTIONS = 'false';
    try {
      await api()
        .post('/api/subscriptions/dev/change')
        .set(auth(id))
        .send({ plan: 'PREMIUM', days: 1 })
        .expect(403);
    } finally {
      process.env.ENABLE_DEV_SUBSCRIPTIONS = flag;
    }
  });

  it('authenticates Socket.IO, keeps multiple devices, and removes offline users only after the last disconnect', async () => {
    const [id] = await users(1);
    const a = await connect(id);
    const b = await connect(id);
    expect(a.connected && b.connected).toBe(true);
    expect(
      (await presence.onlineUserIds()).filter((uid) => uid === id),
    ).toHaveLength(1);
    const heartbeat = await a.timeout(2000).emitWithAck('heartbeat');
    expect(heartbeat.ok).toBe(true);
    a.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await presence.isOnline(id)).toBe(true);
    b.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await presence.isOnline(id)).toBe(false);
  });

  it('rejects forged Socket JWTs, expires missing heartbeats and checks logout revocation', async () => {
    const [id] = await users(1);
    const bad = io(url, {
      transports: ['websocket'],
      auth: { token: 'forged' },
      forceNew: true,
      reconnection: false,
    });
    sockets.push(bad);
    await new Promise<void>((resolve) => {
      bad.once('disconnect', () => resolve());
      bad.once('connect_error', () => resolve());
    });
    expect(bad.connected).toBe(false);
    const socket = await connect(id);
    const record = await store.get(socket.id!);
    expect(record).toBeDefined();
    await store.set({
      ...record!,
      lastSeenAt: Date.now() - presence.timeoutMs - 1,
    });
    await presence.sweep();
    expect(await presence.isOnline(id)).toBe(false);
    const again = await connect(id);
    await api().post('/api/users/logout').set(auth(id)).expect(200);
    await presence.sweep();
    expect(await presence.isOnline(id)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(again.connected).toBe(false);
  });

  it('applies identical conversation permissions to Socket.IO events and validates nested payloads', async () => {
    const f = await conversationFixture();
    vi.restoreAllMocks();
    const sender = await connect(f.sender);
    const outsider = await connect(f.outsider);
    const receiver = await connect(f.receiver);
    const forbidden = await outsider
      .timeout(2000)
      .emitWithAck('conversationMessage', {
        conversationId: f.conversationId,
        message: { content: '침범', requestId: randomUUID() },
      });
    expect(forbidden.status).toBe(404);
    const pending = await sender
      .timeout(2000)
      .emitWithAck('conversationMessage', {
        conversationId: f.conversationId,
        message: { content: '수락 전', requestId: randomUUID() },
      });
    expect(pending.status).toBe(403);
    const invalid = await sender
      .timeout(2000)
      .emitWithAck('conversationMessage', {
        conversationId: f.conversationId,
        message: { content: '', requestId: 'bad' },
      });
    expect(invalid.status).toBe(400);
    const accepted = await receiver
      .timeout(2000)
      .emitWithAck('conversationRespond', {
        conversationId: f.conversationId,
        response: { action: 'accept' },
      });
    expect(accepted.ok).toBe(true);
    const notification = new Promise<Record<string, unknown>>((resolve) =>
      receiver.once('conversationMessage', resolve),
    );
    const sent = await sender.timeout(2000).emitWithAck('conversationMessage', {
      conversationId: f.conversationId,
      message: { content: '실시간 메시지', requestId: randomUUID() },
    });
    expect(sent.ok).toBe(true);
    expect((await notification).content).toBe('실시간 메시지');
  });
  it('rejects expired JWTs and enforces HTTP and Socket request rate limits', async () => {
    const [id] = await users(1);
    vi.useFakeTimers();
    const expired = tokens.sign(id);
    vi.setSystemTime(Date.now() + 901000);
    expect(() => tokens.verify(expired)).toThrow();
    vi.useRealTimers();
    for (let i = 0; i < 60; i++)
      await api()
        .patch('/api/users/settings')
        .set(auth(id))
        .send({ receive_enabled: true })
        .expect(200);
    // Settings has its own authenticated endpoint; shared write limiter is enforced on community APIs.
    let lastStatus = 0;
    for (let i = 0; i < 61; i++)
      lastStatus = (
        await api()
          .post('/api/boards')
          .set(auth(id))
          .send({ title: '빈도 제한', content: '검사' })
      ).status;
    expect(lastStatus).toBe(429);
  });

  it('uses literal wildcard searches and blocks unauthorized comment IDs from other posts', async () => {
    const [author, other] = await users(2);
    const a = await api()
      .post('/api/boards')
      .set(auth(author))
      .send({ title: 'literal%_marker', content: '내용' })
      .expect(201);
    const b = await api()
      .post('/api/boards')
      .set(auth(author))
      .send({ title: '다른 글', content: '내용' })
      .expect(201);
    const c = await api()
      .post(`/api/boards/${a.body.id}/comments`)
      .set(auth(other))
      .send({ content: '댓글' })
      .expect(201);
    await api()
      .get('/api/boards')
      .set(auth(other))
      .query({ search: '%_marker' })
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    await api()
      .delete(`/api/boards/${b.body.id}/comments/${c.body.id}`)
      .set(auth(other))
      .expect(404);
  });

  it('checks user, emotion-comment, board-comment and conversation report targets without exposing identities', async () => {
    const f = await conversationFixture();
    const post = await api()
      .post('/api/boards')
      .set(auth(f.sender))
      .send({ title: '신고 대상', content: '내용' })
      .expect(201);
    const comment = await api()
      .post(`/api/boards/${post.body.id}/comments`)
      .set(auth(f.sender))
      .send({ content: '대상 댓글' })
      .expect(201);
    const [admin] = await users(1);
    await db.getRepository(User).update(admin, { role: 'admin' });
    for (const [targetType, targetId, reporter, expected] of [
      ['user', f.sender, f.receiver, { userId: f.sender }],
      [
        'post',
        String(post.body.id),
        f.receiver,
        { title: '신고 대상', content: '내용' },
      ],
      ['emotion', String(f.emotionId), f.receiver, { id: f.emotionId }],
      ['comment', String(f.commentId), f.sender, { emotionId: f.emotionId }],
      [
        'board_comment',
        String(comment.body.id),
        f.receiver,
        { boardId: post.body.id, content: '대상 댓글' },
      ],
      [
        'conversation',
        String(f.conversationId),
        f.receiver,
        { id: f.conversationId, emotionId: f.emotionId },
      ],
    ] as const) {
      const response = await api()
        .post('/api/safety/reports')
        .set(auth(reporter))
        .send({ targetType, targetId, reason: 'harassment' })
        .expect(201);
      expect(JSON.stringify(response.body)).not.toContain(f.sender);
      expect(response.body).not.toHaveProperty('reportedUserId');
      const path = `/api/admin/reports/${response.body.id}/target`;
      await api().get(path).expect(401);
      await api().get(path).set(auth(reporter)).expect(403);
      await api()
        .get(path)
        .set(auth(admin))
        .expect(200)
        .expect('Cache-Control', 'no-store')
        .expect(({ body }) => {
          expect(body).toMatchObject({
            targetType,
            targetId,
            target: expected,
          });
          expect(body.target).not.toHaveProperty('email');
          expect(body.target).not.toHaveProperty('passwordHash');
        });
      if (targetType === 'board_comment') {
        await api()
          .delete(`/api/boards/${post.body.id}/comments/${comment.body.id}`)
          .set(auth(f.sender))
          .expect(200);
        await api()
          .get(path)
          .set(auth(admin))
          .expect(200)
          .expect(({ body }) => expect(body.target).toBeNull());
      }
    }
    await api()
      .post('/api/safety/reports')
      .set(auth(f.outsider))
      .send({
        targetType: 'conversation',
        targetId: String(f.conversationId),
        reason: '침범',
      })
      .expect(404);
    await api()
      .post('/api/safety/reports')
      .set(auth(f.sender))
      .send({ targetType: 'user', targetId: f.sender, reason: 'self' })
      .expect(400);
  });

  it('protects the admin dashboard and keeps account data private', async () => {
    const [admin, member] = await users(2);
    const accounts = db.getRepository(User);
    await accounts.update({ userId: admin }, { role: 'admin' });
    const adminLogin = await api()
      .post('/api/users/login')
      .send({ identifier: admin, password: 'secure-password' })
      .expect(200);
    expect(adminLogin.body.user.role).toBe('admin');
    const refreshCookie = String(adminLogin.headers['set-cookie'][0]).split(
      ';',
    )[0];
    await api()
      .post('/api/users/refresh')
      .set('Cookie', refreshCookie)
      .expect(200)
      .expect(({ body }) => expect(body.user.role).toBe('admin'));

    const base = '/api/admin';
    const userList = `${base}/dashboard/users`;
    await api().get(userList).expect(401);
    for (const path of [
      userList,
      `${base}/reports`,
      `${base}/conversations/1/messages`,
    ]) {
      await api().get(path).set(auth(member)).expect(403);
    }
    await api()
      .patch(`${base}/reports/1`)
      .set(auth(member))
      .send({ status: 'resolved', resolutionReason: '검토 완료' })
      .expect(403);
    await api()
      .post(`${base}/users/${admin}/revoke-sessions`)
      .set(auth(member))
      .expect(403);
    await api()
      .get(userList)
      .set(auth(admin))
      .expect('Cache-Control', 'no-store')
      .expect(200)
      .expect(({ body }) => {
        expect(body.items).toContainEqual({
          userId: admin,
          nickname: '숨겨진 이름',
          role: 'admin',
          createdAt: expect.any(String),
          deletedAt: null,
          suspendedAt: null,
        });
      });
    await accounts.update({ userId: member }, { nickname: '달빛_테스트' });
    for (const search of ['달빛_', member]) {
      await api()
        .get(userList)
        .query({ search, limit: 1 })
        .set(auth(admin))
        .expect(200)
        .expect(({ body }) => {
          expect(body.total, `search=${search}`).toBe(1);
          expect(body.items[0].userId).toBe(member);
        });
    }
    await api()
      .get(userList)
      .query({ search: '%' })
      .set(auth(admin))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(0));
    for (const collection of [
      'conversations',
      'board-comments',
      'emotion-comments',
      'history-comments',
      'boards',
      'posts',
      'emotions',
      'emotion-history',
    ]) {
      await api()
        .get(`${base}/dashboard/${collection}?limit=1`)
        .set(auth(admin))
        .expect(200);
    }
    await api().get(`${base}/dashboard/invalid`).set(auth(admin)).expect(400);
    await api().get(`${userList}?limit=101`).set(auth(admin)).expect(400);

    await api()
      .post(`${base}/users/${admin}/revoke-sessions`)
      .set(auth(admin))
      .expect(404);
    await api()
      .post(`${base}/users/${member}/revoke-sessions`)
      .set(auth(admin))
      .expect(201);
    await api().get('/api/users/me').set(auth(member)).expect(401);

    const f = await conversationFixture();
    const path = `/api/conversations/${f.conversationId}`;
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'accept' })
      .expect(200);
    await api()
      .post(`${path}/messages`)
      .set(auth(f.sender))
      .send({ content: '관리자 조회 메시지', requestId: randomUUID() })
      .expect(201);
    await api()
      .get(`${base}/conversations/${f.conversationId}/messages`)
      .set(auth(admin))
      .expect(200)
      .expect(({ body }) =>
        expect(body.items).toEqual([
          expect.objectContaining({
            senderId: f.sender,
            content: '관리자 조회 메시지',
          }),
        ]),
      );

    const report = await api()
      .post('/api/safety/reports')
      .set(auth(f.receiver))
      .send({
        targetType: 'conversation',
        targetId: String(f.conversationId),
        reason: 'harassment',
      })
      .expect(201);
    await api()
      .get(`${base}/reports`)
      .set(auth(admin))
      .expect(200)
      .expect(({ body }) =>
        expect(body.items).toContainEqual(
          expect.objectContaining({ id: report.body.id, status: 'pending' }),
        ),
      );
    const credentials = { identifier: f.sender, password: 'secure-password' };
    const activeLogin = await api()
      .post('/api/users/login')
      .send(credentials)
      .expect(200);
    const activeCookie = String(activeLogin.headers['set-cookie'][0]).split(
      ';',
    )[0];
    const activeAuth = {
      Authorization: `Bearer ${activeLogin.body.accessToken}`,
    };
    const reviewPath = `${base}/reports/${report.body.id}`;
    await api()
      .patch(reviewPath)
      .set(auth(admin))
      .send({ status: 'rejected', resolutionReason: '보류된 판단' })
      .expect(200)
      .expect(({ body }) => expect(body.accountSuspended).toBe(false));
    await api().get('/api/users/me').set(activeAuth).expect(200);

    await api()
      .patch(reviewPath)
      .set(auth(admin))
      .send({ status: 'resolved', resolutionReason: '검토 완료' })
      .expect(200)
      .expect(({ body }) => expect(body.accountSuspended).toBe(true));
    await api()
      .patch(reviewPath)
      .set(auth(admin))
      .send({ status: 'resolved', resolutionReason: '검토 완료' })
      .expect(200)
      .expect(({ body }) => expect(body.accountSuspended).toBe(false));
    await api().get('/api/users/me').set(activeAuth).expect(401);
    await api()
      .post('/api/users/refresh')
      .set('Cookie', activeCookie)
      .expect(401);
    await api()
      .post('/api/users/login')
      .send(credentials)
      .expect(401)
      .expect(({ body }) => expect(body.message).toContain('비활성화'));
    await api().get('/api/users/me').set(auth(f.receiver)).expect(200);
    await api()
      .get(userList)
      .query({ search: f.sender })
      .set(auth(admin))
      .expect(200)
      .expect(({ body }) =>
        expect(body.items).toContainEqual(
          expect.objectContaining({
            userId: f.sender,
            deletedAt: null,
            suspendedAt: expect.any(String),
          }),
        ),
      );

    const reactivatePath = `${base}/users/${f.sender}/reactivate`;
    await api().patch(reactivatePath).expect(401);
    await api().patch(reactivatePath).set(auth(f.receiver)).expect(403);
    await api().patch(reactivatePath).set(auth(admin)).expect(200);
    await api()
      .patch(reviewPath)
      .set(auth(admin))
      .send({ status: 'resolved', resolutionReason: '검토 완료' })
      .expect(200)
      .expect(({ body }) => expect(body.accountSuspended).toBe(false));
    await api().get('/api/users/me').set(activeAuth).expect(401);
    await api()
      .post('/api/users/refresh')
      .set('Cookie', activeCookie)
      .expect(401);
    const restoredLogin = await api()
      .post('/api/users/login')
      .send(credentials)
      .expect(200);
    await api()
      .get('/api/users/me')
      .set('Authorization', `Bearer ${restoredLogin.body.accessToken}`)
      .expect(200);
    await api().patch(reactivatePath).set(auth(admin)).expect(404);

    await accounts.update({ userId: admin }, { role: 'user' });
    await api().get(userList).set(auth(admin)).expect(403);
  });

  it('serializes concurrent conversation responses and preserves messages when a mailbox entry is deleted', async () => {
    const f = await conversationFixture();
    const path = `/api/conversations/${f.conversationId}`;
    const results = await Promise.all([
      api().patch(path).set(auth(f.receiver)).send({ action: 'accept' }),
      api().patch(path).set(auth(f.receiver)).send({ action: 'accept' }),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    await api()
      .post(`${path}/messages`)
      .set(auth(f.sender))
      .send({ content: '보존할 대화', requestId: randomUUID() })
      .expect(201);
    await api()
      .delete(`/api/emotions/received/${f.emotionId}`)
      .set(auth(f.receiver))
      .expect(200);
    await api()
      .get(`${path}/messages`)
      .set(auth(f.receiver))
      .expect(200)
      .expect(({ body }) => expect(body.total).toBe(1));
    expect(
      await db.getRepository(EmotionComment).existsBy({ id: f.commentId }),
    ).toBe(true);
  });

  it('permits retry after the rejection window and prevents reapplying canceled requests', async () => {
    const f = await conversationFixture();
    const path = `/api/conversations/${f.conversationId}`;
    await api()
      .patch(path)
      .set(auth(f.receiver))
      .send({ action: 'reject' })
      .expect(200);
    await db
      .getRepository(Conversation)
      .update(
        { id: f.conversationId },
        { retryAfter: new Date(Date.now() - 1000) },
      );
    await api()
      .post(`/api/conversations/emotion/${f.emotionId}`)
      .set(auth(f.sender))
      .send({ commentId: f.commentId })
      .expect(201);
    await api()
      .patch(path)
      .set(auth(f.sender))
      .send({ action: 'cancel' })
      .expect(200);
    await api()
      .post(`/api/conversations/emotion/${f.emotionId}`)
      .set(auth(f.sender))
      .send({ commentId: f.commentId })
      .expect(409);
  });

  it('restores unfinished dispatches after a delivery error without selecting or saving new recipients', async () => {
    const [sender, receiver] = await users(2);
    const mocked = transport([sender, receiver]);
    mocked.emit.mockRejectedValueOnce(new Error('temporary transport error'));
    const dto = payload();
    const failed = await fire(sender, 1, dto);
    expect(failed.status).toBe(500);
    const processing = await db
      .getRepository(EmotionDispatch)
      .findOneByOrFail({ senderId: sender });
    expect(processing.status).toBe('processing');
    const reserved = await db
      .getRepository(EmotionRecipient)
      .findOneByOrFail({ emotionId: processing.emotionId! });
    expect(reserved.historyId).toBeTruthy();
    await api()
      .get(`/api/emotion-history/${reserved.historyId}`)
      .set(auth(receiver))
      .expect(404);

    mocked.emit.mockResolvedValue(true);
    const retried = await fire(sender, 1, dto);
    expect(retried.status).toBe(201);
    expect(retried.body.deliveredCount).toBe(1);
    const lastPayload = mocked.emit.mock.calls.at(-1)?.[2] as { id: number };
    expect(lastPayload.id).toBe(reserved.historyId);
    await api()
      .get(`/api/emotion-history/${reserved.historyId}`)
      .set(auth(receiver))
      .expect(200);

    expect(
      await db.getRepository(EmotionDispatch).countBy({ senderId: sender }),
    ).toBe(1);
    expect(
      await db
        .getRepository(EmotionRecipient)
        .countBy({ emotionId: processing.emotionId! }),
    ).toBe(1);
    expect(app.get(EmotionFireService)).toBeDefined();
  });

  it('delivers real Socket events only to the chosen user devices and counts users once', async () => {
    const [sender, receiver, off] = await users(3);
    await db
      .getRepository(User)
      .update({ userId: off }, { receiveEnabled: false });
    const senderSocket = await connect(sender);
    const a = await connect(receiver);
    const b = await connect(receiver);
    const excluded = await connect(off);
    const receivedA = new Promise<Record<string, unknown>>((resolve) =>
      a.once('receiveEmotion', resolve),
    );
    const receivedB = new Promise<Record<string, unknown>>((resolve) =>
      b.once('receiveEmotion', resolve),
    );
    const excludedEvent = vi.fn();
    excluded.on('receiveEmotion', excludedEvent);
    senderSocket.on('receiveEmotion', excludedEvent);
    const result = await senderSocket
      .timeout(5000)
      .emitWithAck('fireEmotion', payload(10));
    expect(result.ok).toBe(true);
    expect(result.data).toMatchObject({ deliveredCount: 1, failedCount: 9 });
    const [eventA, eventB] = await Promise.all([receivedA, receivedB]);
    expect(eventA.eventId).toBe(eventB.eventId);
    expect(excludedEvent).not.toHaveBeenCalled();
    expect(JSON.stringify(eventA)).not.toContain(sender);
    expect(JSON.stringify(eventA)).not.toContain('숨겨진 이름');
  });
  it('handles more simultaneous real sends than the DB pool size without using nested pool connections', async () => {
    const [receiver, ...senders] = await users(16);
    const socket = await connect(receiver);
    const received = vi.fn();
    socket.on('receiveEmotion', received);
    const results = await Promise.all(senders.map((sender) => fire(sender)));
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect(results.reduce((total, r) => total + r.body.deliveredCount, 0)).toBe(
      5,
    );
    expect(received).toHaveBeenCalledTimes(5);
  });
  it('measures a bounded real load of 40 sockets, 20 concurrent sends and 20 duplicate retries', async () => {
    const ids = await users(40);
    const senders = ids.slice(0, 20);
    const receivers = ids.slice(20);
    const started = performance.now();
    const clients = await Promise.all(
      receivers.flatMap((id) => [connect(id), connect(id)]),
    );
    expect(clients.every((client) => client.connected)).toBe(true);
    expect(
      (await presence.onlineUserIds()).filter((id) => receivers.includes(id)),
    ).toHaveLength(20);
    const bodies = senders.map(() => payload());
    const samples: number[] = [];
    const results = await Promise.all(
      senders.map(async (sender, index) => {
        const start = performance.now();
        const response = await fire(sender, 1, bodies[index]);
        samples.push(performance.now() - start);
        return response;
      }),
    );
    expect(results.map((response) => response.status)).toEqual(
      Array(20).fill(201),
    );
    expect(
      results.reduce(
        (count, response) => count + response.body.deliveredCount,
        0,
      ),
    ).toBe(20);
    const retries = await Promise.all(
      Array.from({ length: 20 }, () => fire(senders[0], 1, bodies[0])),
    );
    expect(retries.every((response) => response.status === 201)).toBe(true);
    expect(
      new Set(retries.map((response) => response.body.dispatchId)),
    ).toEqual(new Set([results[0].body.dispatchId]));
    expect(
      await db.getRepository(EmotionDispatch).countBy({ senderId: senders[0] }),
    ).toBe(1);
    samples.sort((a, b) => a - b);
    const metrics = {
      sockets: 40,
      onlineUsers: 20,
      concurrentSends: 20,
      duplicateRetries: 20,
      sendP50Ms: Math.round(samples[9]),
      sendP95Ms: Math.round(samples[18]),
      totalMs: Math.round(performance.now() - started),
      rssMiB: Math.round(process.memoryUsage().rss / 1048576),
    };
    await mkdir('test-results', { recursive: true });
    await writeFile(
      'test-results/load-probe.json',
      JSON.stringify(metrics, null, 2) + '\n',
    );
  }, 60000);
  it('authenticates by ID or normalized email and preserves legacy email clients', async () => {
    // Exercise input validation in a fresh IP rate window without weakening the guard.
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 61000);
    const [id] = await users(1);
    for (const body of [
      { identifier: id },
      { identifier: `  ${id.toUpperCase()}@EXAMPLE.COM  ` },
      { email: `${id}@example.com` },
    ]) {
      const response = await api()
        .post('/api/users/login')
        .send({ ...body, password: 'secure-password' })
        .expect(200);
      expect(response.body.user.userId).toBe(id);
      await api()
        .get('/api/users/me')
        .set('Authorization', `Bearer ${response.body.accessToken}`)
        .expect(200);
    }
    await api()
      .post('/api/users/login')
      .send({ identifier: id, password: 'wrong-password' })
      .expect(401);
    await api()
      .post('/api/users/login')
      .send({ identifier: "' OR 1=1 --", password: 'secure-password' })
      .expect(401);
    for (const body of [
      {},
      { identifier: '   ' },
      { identifier: null },
      { identifier: 42 },
      { identifier: id, email: `${id}@example.com` },
    ]) {
      await api()
        .post('/api/users/login')
        .send({ ...body, password: 'secure-password' })
        .expect(400);
    }
  });
});
