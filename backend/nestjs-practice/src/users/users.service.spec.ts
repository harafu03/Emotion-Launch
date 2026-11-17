import { createHash } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { UpdateSettingsDto } from './dto/update-settings.dto.js';
import { User } from './entities/user.entity.js';
import { JwtTokenService } from './jwt-token.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let savedUser: User | undefined;
  const queryBuilder = {
    addSelect: vi.fn(),
    select: vi.fn(),
    where: vi.fn(),
    andWhere: vi.fn(),
    update: vi.fn(),
    set: vi.fn(),
    execute: vi.fn(() => Promise.resolve({ affected: 1 })),
    getOne: vi.fn(() => Promise.resolve(savedUser ?? null)),
  };
  const userRepository = {
    findOne: vi.fn(),
    create: vi.fn((user: Partial<User>) => user as User),
    save: vi.fn((user: User) => {
      savedUser = Object.assign(new User(), user, {
        createdAt: new Date(),
        updatedAt: new Date(),
        authVersion: user.authVersion ?? 0,
        deletedAt: user.deletedAt ?? null,
      });
      return Promise.resolve(savedUser);
    }),
    update: vi.fn((_criteria: unknown, changes: Partial<User>) => {
      if (savedUser) Object.assign(savedUser, changes);
      return Promise.resolve({ affected: 1 });
    }),
    createQueryBuilder: vi.fn(() => queryBuilder),
  };
  const jwtTokenService = {
    verifyRefresh: vi.fn(() => ({ userId: 'harafu', authVersion: 0 })),
    sign: vi.fn(() => 'signed-token'),
    signRefresh: vi.fn(() => ({
      token: 'signed-refresh-token',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    })),
    expiresIn: 900,
    refreshExpiresIn: 7 * 24 * 60 * 60,
  };

  beforeEach(async () => {
    savedUser = undefined;
    vi.clearAllMocks();
    queryBuilder.update.mockReturnValue(queryBuilder);
    queryBuilder.set.mockReturnValue(queryBuilder);
    queryBuilder.addSelect.mockReturnValue(queryBuilder);
    queryBuilder.select.mockReturnValue(queryBuilder);
    queryBuilder.where.mockReturnValue(queryBuilder);
    queryBuilder.andWhere.mockReturnValue(queryBuilder);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: JwtTokenService, useValue: jwtTokenService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('hashes the password and returns only public registration fields', async () => {
    const user = await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);

    expect(savedUser?.passwordHash).toMatch(/^scrypt\$/);
    expect(user).toMatchObject({
      userId: 'harafu',
      email: 'harafu@example.com',
      phoneNumber: '+821012345678',
    });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('issues a token for the correct password and rejects an incorrect one', async () => {
    await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);
    const credentials = {
      email: 'harafu@example.com',
      password: 'secure-password',
    } satisfies LoginUserDto;

    await expect(service.login(credentials)).resolves.toMatchObject({
      accessToken: 'signed-token',
      refreshToken: 'signed-refresh-token',
      tokenType: 'Bearer',
      user: { userId: 'harafu' },
    });

    await expect(
      service.login({ ...credentials, password: 'wrong-password' }),
    ).rejects.toThrow('아이디, 이메일 또는 비밀번호가 올바르지 않습니다.');
  });

  it('persists settings and returns only the public settings fields', async () => {
    await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);
    Object.assign(savedUser!, {
      nickname: null,
      profileImageUrl: null,
      senderPublic: false,
      receiveEnabled: true,
      receiveLevel: 'normal',
      notificationsEnabled: true,
      notifyEmotionReceived: true,
      notifyComments: true,
      notifyConversations: true,
      accountPublic: true,
    });

    const settings = await service.updateSettings('harafu', {
      nickname: '바람',
      profile_image_url: 'https://example.com/avatar.jpg',
      account_public: false,
      notifications_enabled: false,
      notify_emotion_received: false,
      notify_comments: false,
      notify_conversations: false,
      sender_public: true,
      receive_enabled: false,
      receive_level: 'high',
    } satisfies UpdateSettingsDto);

    expect(settings).toMatchObject({
      nickname: '바람',
      sender_public: true,
      receive_enabled: false,
      receive_level: 'high',
    });
    expect(savedUser).toMatchObject({
      nickname: '바람',
      senderPublic: true,
      receiveEnabled: false,
      receiveLevel: 'high',
    });
    expect(settings).toMatchObject({
      profile_image_url: 'https://example.com/avatar.jpg',
      account_public: false,
      notifications_enabled: false,
      notify_emotion_received: false,
      notify_comments: false,
      notify_conversations: false,
    });
    expect(userRepository.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: 'harafu' }),
      expect.objectContaining({
        receiveEnabled: false,
        receiveLevel: 'high',
        senderPublic: true,
        profileImageUrl: 'https://example.com/avatar.jpg',
        accountPublic: false,
        notificationsEnabled: false,
      }),
    );
    expect(settings).not.toHaveProperty('userId');
  });

  it('returns profile fields only when the account is public', async () => {
    await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);
    Object.assign(savedUser!, {
      nickname: '바람',
      profileImageUrl: 'https://example.com/avatar.jpg',
      accountPublic: true,
      deletedAt: null,
    });

    await expect(service.getPublicProfile('harafu')).resolves.toEqual({
      nickname: '바람',
      profile_image_url: 'https://example.com/avatar.jpg',
    });

    queryBuilder.getOne.mockResolvedValueOnce(null);
    await expect(service.getPublicProfile('harafu')).rejects.toThrow(
      '공개된 프로필을 찾을 수 없습니다.',
    );
  });
  async function registerUser() {
    await service.register({
      userId: 'harafu',
      email: 'harafu@example.com',
      password: 'secure-password',
      phone_number: '+821012345678',
    });
  }

  it('rotates the refresh token with an atomic hash comparison', async () => {
    await registerUser();
    const hash = createHash('sha256').update('old-refresh').digest('hex');
    savedUser!.refreshTokenHash = hash;
    savedUser!.refreshTokenExpiresAt = new Date(Date.now() + 60_000);
    const result = await service.refresh('old-refresh');
    expect(result.refreshToken).toBe('signed-refresh-token');
    expect(userRepository.update).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'harafu',
        authVersion: 0,
        refreshTokenHash: hash,
      }),
      expect.objectContaining({
        refreshTokenHash: createHash('sha256')
          .update(result.refreshToken)
          .digest('hex'),
      }),
    );
  });

  it('revokes sessions when an old refresh token is reused', async () => {
    await registerUser();
    savedUser!.refreshTokenHash = createHash('sha256')
      .update('new-refresh')
      .digest('hex');
    savedUser!.refreshTokenExpiresAt = new Date(Date.now() + 60_000);
    await expect(service.refresh('old-refresh')).rejects.toThrow('재사용');
    expect(queryBuilder.set).toHaveBeenCalledWith(
      expect.objectContaining({
        refreshTokenHash: null,
        refreshTokenExpiresAt: null,
        authVersion: expect.any(Function),
      }),
    );
  });

  it('rejects a login session if the account was revoked during password verification', async () => {
    await registerUser();
    userRepository.update.mockResolvedValueOnce({ affected: 0 });
    await expect(
      service.login({
        email: 'harafu@example.com',
        password: 'secure-password',
      }),
    ).rejects.toThrow('인증 정보가 변경되었습니다.');
  });

  it('updates only profile fields without restoring stale session data', async () => {
    await registerUser();
    await service.updateProfile('harafu', { email: 'new@example.com' });
    expect(userRepository.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: 'harafu' }),
      { email: 'new@example.com' },
    );
  });

  it('requires the current password before deleting an account', async () => {
    await registerUser();
    await expect(
      service.deleteAccount('harafu', { password: 'wrong-password' }),
    ).rejects.toThrow('비밀번호');
    expect(userRepository.update).not.toHaveBeenCalled();
  });
  it('rejects empty settings and clears optional profile fields', async () => {
    await registerUser();
    await expect(service.updateSettings('harafu', {})).rejects.toThrow(
      '하나 이상',
    );
    await service.updateSettings('harafu', {
      nickname: null,
      profile_image_url: null,
    });
    expect(userRepository.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: 'harafu' }),
      { nickname: null, profileImageUrl: null },
    );
  });
});
