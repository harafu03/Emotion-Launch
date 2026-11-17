import {
  ConversationActionDto,
  ConversationMessageDto,
} from './dto/conversation.dto.js';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull, Not } from 'typeorm';
import { PageDto, pageResult } from '../common/api.dto.js';
import { SafetyService } from '../safety/safety.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { EmotionComment } from './entities/emotion-comment.entity.js';
import { Emotion } from './entities/emotion.entity.js';
import { Conversation } from './entities/conversation.entity.js';
import { ConversationMessage } from './entities/conversation-message.entity.js';
@Injectable()
export class ConversationsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly safety: SafetyService,
    private readonly presence: PresenceService,
  ) {}
  private view(c: Conversation, viewer: string) {
    return {
      id: c.id,
      emotionId: c.emotionId,
      status: c.status,
      isRequester: c.emotionAuthorId === viewer,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      closedAt: c.closedAt,
      retryAfter: c.retryAfter,
      lastMessageAt: c.lastMessageAt,
    };
  }
  private messageView(m: ConversationMessage, viewer: string) {
    return {
      id: m.id,
      conversationId: m.conversationId,
      content: m.content,
      isMine: m.senderId === viewer,
      readAt: m.readAt,
      createdAt: m.createdAt,
      requestId: m.requestId,
    };
  }
  private async load(id: number, viewer: string, manager = this.db.manager) {
    const c = await manager.getRepository(Conversation).findOneBy({ id });
    if (!c || ![c.emotionAuthorId, c.commentAuthorId].includes(viewer))
      throw new NotFoundException('대화방을 찾을 수 없습니다.');
    await this.safety.assertInteraction(
      viewer,
      c.emotionAuthorId === viewer ? c.commentAuthorId : c.emotionAuthorId,
      manager,
    );
    return c;
  }
  private async locked(id: number, viewer: string, manager: EntityManager) {
    const original = await this.load(id, viewer, manager);
    await this.safety.lockUsers(manager, [
      original.emotionAuthorId,
      original.commentAuthorId,
    ]);
    const c = await manager
      .getRepository(Conversation)
      .createQueryBuilder('c')
      .where('c.id = :id', { id })
      .setLock('pessimistic_write')
      .getOneOrFail();
    await this.safety.assertInteraction(
      c.emotionAuthorId,
      c.commentAuthorId,
      manager,
    );
    return c;
  }
  async request(emotionId: number, viewer: string, commentId: number) {
    const row = await this.db.transaction(async (manager) => {
      const emotion = await manager
        .getRepository(Emotion)
        .findOneBy({ id: emotionId });
      if (!emotion || emotion.authorId !== viewer)
        throw new ForbiddenException(
          '감정 작성자만 대화를 신청할 수 있습니다.',
        );
      const comment = await manager
        .getRepository(EmotionComment)
        .findOneBy({ id: commentId, emotionId, deletedAt: IsNull() });
      if (!comment || comment.authorId === viewer)
        throw new NotFoundException('대화 상대 댓글을 찾을 수 없습니다.');
      await this.safety.lockUsers(manager, [viewer, comment.authorId]);
      await this.safety.emotionAccess(emotionId, comment.authorId, manager);
      await this.safety.assertInteraction(viewer, comment.authorId, manager);
      const repo = manager.getRepository(Conversation);
      const existing = await repo.findOneBy({
        emotionId,
        emotionAuthorId: viewer,
        commentAuthorId: comment.authorId,
      });
      if (
        existing &&
        (existing.status !== 'rejected' ||
          !existing.retryAfter ||
          existing.retryAfter > new Date())
      )
        throw new ConflictException('이미 신청했거나 재신청 제한 중입니다.');
      return repo.save(
        repo.create({
          id: existing?.id,
          emotionId,
          emotionAuthorId: viewer,
          commentAuthorId: comment.authorId,
          sourceCommentId: comment.id,
          status: 'pending',
          respondedAt: null,
          retryAfter: null,
          closedAt: null,
        }),
      );
    });
    await this.presence.emitToUser(
      row.commentAuthorId,
      'conversationRequest',
      this.view(row, row.commentAuthorId),
    );
    return this.view(row, viewer);
  }
  async action(
    id: number,
    viewer: string,
    action: ConversationActionDto['action'],
  ) {
    const row = await this.db.transaction(async (manager) => {
      const c = await this.locked(id, viewer, manager);
      if (action === 'accept' || action === 'reject') {
        if (c.commentAuthorId !== viewer)
          throw new ForbiddenException('받는 사람만 응답할 수 있습니다.');
        if (c.status !== 'pending')
          throw new ConflictException('이미 처리된 신청입니다.');
        c.status = action === 'accept' ? 'accepted' : 'rejected';
        c.respondedAt = new Date();
        c.retryAfter =
          action === 'reject' ? new Date(Date.now() + 86400000) : null;
      } else if (action === 'cancel') {
        if (c.emotionAuthorId !== viewer) throw new ForbiddenException();
        if (c.status !== 'pending') throw new ConflictException();
        c.status = 'canceled';
        c.respondedAt = new Date();
      } else {
        if (c.status !== 'accepted')
          throw new ConflictException('수락된 대화만 종료할 수 있습니다.');
        c.status = 'closed';
        c.closedAt = new Date();
      }
      return manager.getRepository(Conversation).save(c);
    });
    for (const uid of [row.emotionAuthorId, row.commentAuthorId])
      await this.presence.emitToUser(
        uid,
        'conversationUpdated',
        this.view(row, uid),
      );
    return this.view(row, viewer);
  }
  async list(viewer: string, page: PageDto) {
    const [rows, total] = await this.db
      .getRepository(Conversation)
      .findAndCount({
        where: [{ emotionAuthorId: viewer }, { commentAuthorId: viewer }],
        order: { updatedAt: 'DESC', id: 'DESC' },
        skip: (page.page - 1) * page.limit,
        take: page.limit,
      });
    return pageResult(
      rows.map((row) => this.view(row, viewer)),
      total,
      page,
    );
  }
  async detail(id: number, viewer: string) {
    return this.view(await this.load(id, viewer), viewer);
  }
  async messages(id: number, viewer: string, page: PageDto) {
    const c = await this.load(id, viewer);
    if (c.status !== 'accepted' && c.status !== 'closed')
      throw new ForbiddenException('아직 수락하지 않은 대화입니다.');
    const [rows, total] = await this.db
      .getRepository(ConversationMessage)
      .findAndCount({
        where: { conversationId: id },
        order: { id: 'ASC' },
        skip: (page.page - 1) * page.limit,
        take: page.limit,
      });
    return pageResult(
      rows.map((row) => this.messageView(row, viewer)),
      total,
      page,
    );
  }
  async send(id: number, viewer: string, dto: ConversationMessageDto) {
    const outcome = await this.db.transaction(async (manager) => {
      const c = await this.locked(id, viewer, manager);
      if (c.status !== 'accepted')
        throw new ForbiddenException(
          '대화가 수락되어야 메시지를 보낼 수 있습니다.',
        );
      const repo = manager.getRepository(ConversationMessage);
      const existing = await repo.findOneBy({
        conversationId: id,
        senderId: viewer,
        requestId: dto.requestId,
      });
      if (existing) {
        if (existing.content !== dto.content)
          throw new ConflictException(
            'requestId가 다른 내용에 사용되었습니다.',
          );
        return { c, message: existing, replay: true };
      }
      const message = await repo.save(
        repo.create({
          conversationId: id,
          senderId: viewer,
          content: dto.content,
          requestId: dto.requestId,
        }),
      );
      await manager
        .getRepository(Conversation)
        .update({ id }, { lastMessageAt: message.createdAt });
      return { c, message, replay: false };
    });
    if (!outcome.replay)
      for (const uid of [
        outcome.c.emotionAuthorId,
        outcome.c.commentAuthorId,
      ]) {
        await this.presence.emitToUser(
          uid,
          'conversationMessage',
          this.messageView(outcome.message, uid),
        );
      }
    return this.messageView(outcome.message, viewer);
  }
  async read(id: number, viewer: string) {
    const c = await this.load(id, viewer);
    if (!['accepted', 'closed'].includes(c.status))
      throw new ForbiddenException();
    const now = new Date();
    await this.db
      .getRepository(ConversationMessage)
      .update(
        { conversationId: id, senderId: Not(viewer), readAt: IsNull() },
        { readAt: now },
      );
    await this.presence.emitToUser(
      c.emotionAuthorId === viewer ? c.commentAuthorId : c.emotionAuthorId,
      'conversationRead',
      { conversationId: id, readAt: now },
    );
    return { conversationId: id, readAt: now };
  }
}
