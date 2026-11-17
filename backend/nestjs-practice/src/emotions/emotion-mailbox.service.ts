import { MailboxQueryDto } from './dto/mailbox-query.dto.js';
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { Emotion } from './entities/emotion.entity.js';
import { EmotionRecipient } from './entities/emotion-recipient.entity.js';
import { EmotionSendLog } from './entities/emotion-send-log.entity.js';
import { EmotionDispatch } from './entities/emotion-dispatch.entity.js';
import { pageResult } from '../common/api.dto.js';
import { SafetyService } from '../safety/safety.service.js';
@Injectable()
export class EmotionMailboxService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly safety: SafetyService,
  ) {}
  private publicEmotion(e: Emotion) {
    return {
      id: e.id,
      title: e.title,
      content: e.content,
      anonymousName: e.senderPublicAtSend ? e.anonymousName : '익명 사용자',
      createdAt: e.createdAt,
    };
  }
  async sent(userId: string, q: MailboxQueryDto) {
    const qb = this.db
      .getRepository(Emotion)
      .createQueryBuilder('e')
      .where('e.authorId = :userId', { userId })
      .andWhere('e.senderDeletedAt IS NULL');
    if (q.folder !== 'all')
      qb.andWhere(
        q.folder === 'archived'
          ? 'e.senderArchivedAt IS NOT NULL'
          : 'e.senderArchivedAt IS NULL',
      );
    const [rows, total] = await qb
      .orderBy('e.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return pageResult(
      rows.map((e) => ({
        ...this.publicEmotion(e),
        archivedAt: e.senderArchivedAt,
      })),
      total,
      q,
    );
  }
  async received(userId: string, q: MailboxQueryDto) {
    const qb = this.db
      .getRepository(EmotionRecipient)
      .createQueryBuilder('r')
      .innerJoinAndSelect('r.emotion', 'e')
      .where('r.recipientId = :userId', { userId })
      .andWhere('r.deletedAt IS NULL')
      .andWhere('r.status IN (:...statuses)', { statuses: ['sent', 'read'] });
    const blocked = qb
      .subQuery()
      .select('1')
      .from(UserBlock, 'block')
      .where(
        '(block.blockerId = :userId AND block.blockedUserId = e.authorId) OR (block.blockedUserId = :userId AND block.blockerId = e.authorId)',
      )
      .getQuery();
    qb.andWhere(`NOT EXISTS ${blocked}`);

    if (q.folder !== 'all')
      qb.andWhere(
        q.folder === 'archived'
          ? 'r.archivedAt IS NOT NULL'
          : 'r.archivedAt IS NULL',
      );
    const [rows, total] = await qb
      .orderBy('r.id', 'DESC')
      .skip((q.page - 1) * q.limit)
      .take(q.limit)
      .getManyAndCount();
    return pageResult(
      rows.map((r) => ({
        ...this.publicEmotion(r.emotion),
        recipientRecordId: r.id,
        status: r.status,
        deliveredAt: r.deliveredAt,
        readAt: r.readAt,
        archivedAt: r.archivedAt,
      })),
      total,
      q,
    );
  }
  async detail(id: number, userId: string) {
    const emotion = await this.safety.emotionAccess(id, userId);
    if (emotion.authorId === userId) {
      if (emotion.senderDeletedAt) throw new NotFoundException();
      const targets = await this.db
        .getRepository(EmotionRecipient)
        .findBy({ emotionId: id });
      const dispatch = await this.db
        .getRepository(EmotionDispatch)
        .findOneBy({ emotionId: id, senderId: userId });
      const logs = await this.db
        .getRepository(EmotionSendLog)
        .createQueryBuilder('l')
        .innerJoin('l.recipientRecord', 'r')
        .where('r.emotionId = :id', { id })
        .getMany();
      return {
        emotion: this.publicEmotion(emotion),
        dispatchId: dispatch?.id,
        archivedAt: emotion.senderArchivedAt,
        deliveries: targets.map((r) => ({
          recipientRecordId: r.id,
          status: r.status,
          deliveredAt: r.deliveredAt,
          readAt: r.readAt,
          failureReason:
            logs.find((l) => l.emotionRecipientId === r.id)?.errorMessage ??
            null,
        })),
      };
    }
    const recipient = await this.db
      .getRepository(EmotionRecipient)
      .findOneBy({ emotionId: id, recipientId: userId, deletedAt: IsNull() });
    if (!recipient) throw new NotFoundException();
    return {
      emotion: this.publicEmotion(emotion),
      status: recipient.status,
      deliveredAt: recipient.deliveredAt,
      readAt: recipient.readAt,
      archivedAt: recipient.archivedAt,
      note: recipient.note,
    };
  }
  async read(id: number, userId: string) {
    await this.safety.emotionAccess(id, userId);
    await this.db.getRepository(EmotionRecipient).update(
      {
        emotionId: id,
        recipientId: userId,
        deletedAt: IsNull(),
        status: 'sent',
      },
      { status: 'read', readAt: new Date() },
    );
    return this.detail(id, userId);
  }
  async setState(
    id: number,
    userId: string,
    direction: 'sent' | 'received',
    archived?: boolean,
  ) {
    const values =
      archived === undefined
        ? { deletedAt: new Date() }
        : { archivedAt: archived ? new Date() : null };
    let affected: number | null | undefined;
    if (direction === 'sent') {
      affected = (
        await this.db
          .getRepository(Emotion)
          .update(
            { id, authorId: userId, senderDeletedAt: IsNull() },
            archived === undefined
              ? { senderDeletedAt: new Date() }
              : { senderArchivedAt: archived ? new Date() : null },
          )
      ).affected;
    } else {
      affected = (
        await this.db
          .getRepository(EmotionRecipient)
          .update(
            { emotionId: id, recipientId: userId, deletedAt: IsNull() },
            values,
          )
      ).affected;
    }
    if (!affected) throw new NotFoundException();
    return { updated: true };
  }
}
