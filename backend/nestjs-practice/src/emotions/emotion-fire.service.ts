import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomInt } from 'node:crypto';
import { DataSource, In } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { Subscription } from '../users/entities/subscription.entity.js';
import { effectivePlan, PLAN_POLICY } from '../subscriptions/plan-policy.js';
import { PresenceService } from '../presence/presence.service.js';
import { SafetyService } from '../safety/safety.service.js';
import { Emotion } from './entities/emotion.entity.js';
import { EmotionDispatch } from './entities/emotion-dispatch.entity.js';
import { EmotionRecipient } from './entities/emotion-recipient.entity.js';
import { EmotionSendLog } from './entities/emotion-send-log.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';
import { FireEmotionDto } from './dto/fire-emotion.dto.js';

export const RECEIVE_LIMIT = { low: 1, normal: 3, high: 5 } as const;
@Injectable()
export class EmotionFireService implements OnModuleInit, OnModuleDestroy {
  private readonly running = new Map<number, Promise<void>>();
  private timer?: ReturnType<typeof setInterval>;
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly presence: PresenceService,
    private readonly safety: SafetyService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.recover().catch(() => undefined);
    }, 10000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await Promise.allSettled(this.running.values());
  }
  private async recover() {
    const rows = await this.db.getRepository(EmotionDispatch).find({
      where: { status: 'processing' },
      take: 20,
      order: { id: 'ASC' },
    });
    for (const row of rows) await this.deliver(row.id);
  }
  async fire(userId: string, dto: FireEmotionDto) {
    await this.presence.sweep();
    const onlineIds = await this.presence.onlineUserIds();
    const hash = createHash('sha256')
      .update(JSON.stringify([dto.title, dto.content, dto.recipientCount]))
      .digest('hex');
    const dispatch = await this.db.transaction(
      'READ COMMITTED',
      async (manager) => {
        const users = await this.safety.lockUsers(manager, [
          ...onlineIds,
          userId,
        ]);
        const sender = users.find((u) => u.userId === userId && !u.deletedAt);
        if (!sender) throw new UnauthorizedException();
        const repo = manager.getRepository(EmotionDispatch);
        const existing = await repo.findOneBy({
          senderId: userId,
          requestId: dto.requestId,
        });
        if (existing) {
          if (existing.payloadHash !== hash)
            throw new ConflictException(
              '같은 requestId로 내용을 변경할 수 없습니다.',
            );
          return existing;
        }
        const nickname = sender.nickname?.trim();
        if (sender.senderPublic && !nickname)
          throw new BadRequestException(
            '닉네임을 공개하려면 설정에서 닉네임을 먼저 저장해 주세요.',
          );
        if (
          await repo.exists({
            where: { senderId: userId, status: 'processing' },
          })
        )
          throw new ConflictException(
            '이전 발사가 처리 중입니다. 같은 requestId로 결과를 확인하세요.',
          );
        const last = await repo
          .createQueryBuilder('d')
          .where('d.senderId = :userId', { userId })
          .andWhere('d.nextAvailableAt > :now', { now: new Date() })
          .orderBy('d.nextAvailableAt', 'DESC')
          .getOne();
        if (last)
          throw new HttpException(
            {
              message: '발사 쿨다운 중입니다.',
              nextAvailableAt: last.nextAvailableAt,
            },
            429,
          );
        const plan = effectivePlan(
          await manager.getRepository(Subscription).findOneBy({ userId }),
        );
        const policy = PLAN_POLICY[plan];
        if (dto.recipientCount > policy.maxRecipients)
          throw new BadRequestException(
            `현재 등급은 최대 ${policy.maxRecipients}명까지 발사할 수 있습니다.`,
          );
        const blocked = await manager
          .getRepository(UserBlock)
          .find({ where: [{ blockerId: userId }, { blockedUserId: userId }] });
        const blockedIds = new Set(
          blocked.map((b) =>
            b.blockerId === userId ? b.blockedUserId : b.blockerId,
          ),
        );
        const candidates: User[] = [];
        for (const u of users) {
          if (
            u.userId === userId ||
            u.deletedAt ||
            !u.receiveEnabled ||
            blockedIds.has(u.userId) ||
            !onlineIds.includes(u.userId) ||
            !(await this.presence.isOnline(u.userId))
          )
            continue;
          const quota = RECEIVE_LIMIT[u.receiveLevel];
          if (!quota) continue;
          const count = await manager
            .getRepository(EmotionRecipient)
            .createQueryBuilder('r')
            .where('r.recipientId = :id', { id: u.userId })
            .andWhere('r.createdAt >= :cutoff', {
              cutoff: new Date(Date.now() - 1800000),
            })
            .andWhere('r.status IN (:...statuses)', {
              statuses: ['pending', 'sent', 'read'],
            })
            .getCount();
          if (count < quota) candidates.push(u);
        }
        for (let i = candidates.length - 1; i > 0; i--) {
          const j = randomInt(i + 1);
          [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        }
        const targets = candidates.slice(0, dto.recipientCount);
        const emotion = await manager.getRepository(Emotion).save({
          authorId: userId,
          title: dto.title,
          content: dto.content,
          anonymousName: (sender.senderPublic && nickname) || '익명 사용자',
          senderPublicAtSend: sender.senderPublic,
        });
        const batch = await repo.save(
          repo.create({
            senderId: userId,
            requestId: dto.requestId,
            payloadHash: hash,
            emotionId: emotion.id,
            requestedCount: dto.recipientCount,
            cooldownSeconds: policy.cooldownSeconds,
            status: targets.length ? 'processing' : 'completed',
            failureReason:
              targets.length < dto.recipientCount
                ? 'INSUFFICIENT_ELIGIBLE_RECIPIENTS'
                : null,
          }),
        );
        for (const target of targets) {
          const legacyHistory = await manager
            .getRepository(EmotionHistory)
            .save({
              senderId: userId,
              receiverId: target.userId,
              title: emotion.title,
              content: emotion.content,
              anonymousName: emotion.anonymousName,
              senderPublicAtSend: emotion.senderPublicAtSend,
              hiddenAt: new Date(),
            });
          const recipient = await manager.getRepository(EmotionRecipient).save({
            emotionId: emotion.id,
            historyId: legacyHistory.id,
            recipientId: target.userId,
            status: 'pending',
          });
          await manager.getRepository(EmotionSendLog).save({
            emotionRecipientId: recipient.id,
            dedupeKey: `dispatch:${batch.id}:recipient:${recipient.id}`,
            status: 'queued',
            attemptCount: 0,
          });
        }
        return batch;
      },
    );
    await this.deliver(dispatch.id);
    return this.result(dispatch.id, userId);
  }
  private async deliver(id: number) {
    const current = this.running.get(id);
    if (current) return current;
    const work = this.performDelivery(id);
    this.running.set(id, work);
    try {
      await work;
    } finally {
      this.running.delete(id);
    }
  }
  private async performDelivery(id: number) {
    const batch = await this.db
      .getRepository(EmotionDispatch)
      .findOneBy({ id });
    if (!batch || batch.status === 'completed' || !batch.emotionId) return;
    const targets = await this.db
      .getRepository(EmotionRecipient)
      .findBy({ emotionId: batch.emotionId });
    for (const target of targets) {
      await this.db.transaction('READ COMMITTED', async (manager) => {
        const users = await this.safety.lockUsers(manager, [
          batch.senderId,
          target.recipientId,
        ]);
        const recipient = await manager
          .getRepository(EmotionRecipient)
          .findOneByOrFail({ id: target.id });
        if (recipient.status !== 'pending') return;
        const log = await manager
          .getRepository(EmotionSendLog)
          .findOneByOrFail({ emotionRecipientId: recipient.id });
        const emotion = await manager
          .getRepository(Emotion)
          .findOneByOrFail({ id: batch.emotionId! });
        const receiver = users.find(
          (u) => u.userId === recipient.recipientId && !u.deletedAt,
        );
        let reason: string | null = users.some(
          (u) => u.userId === batch.senderId && !u.deletedAt,
        )
          ? null
          : 'SENDER_UNAVAILABLE';
        if (
          !receiver?.receiveEnabled ||
          !(await this.presence.isOnline(recipient.recipientId))
        )
          reason = 'RECIPIENT_UNAVAILABLE';
        try {
          await this.safety.assertInteraction(
            batch.senderId,
            recipient.recipientId,
            manager,
          );
        } catch {
          reason = 'RECIPIENT_UNAVAILABLE';
        }
        if (receiver) {
          const used = await manager
            .getRepository(EmotionRecipient)
            .createQueryBuilder('r')
            .where('r.recipientId = :id', { id: receiver.userId })
            .andWhere('r.id <> :self', { self: recipient.id })
            .andWhere('r.createdAt >= :cutoff', {
              cutoff: new Date(Date.now() - 1800000),
            })
            .andWhere('r.status IN (:...statuses)', {
              statuses: ['sent', 'read'],
            })
            .getCount();
          if (used >= (RECEIVE_LIMIT[receiver.receiveLevel] ?? 0))
            reason = 'RECEIVE_LIMIT_REACHED';
        }
        if (!reason) {
          // The compatibility history ID was committed in preparation, so retries emit the same ID.
          const history = recipient.historyId
            ? await manager
                .getRepository(EmotionHistory)
                .findOneByOrFail({ id: recipient.historyId })
            : await manager.getRepository(EmotionHistory).save({
                senderId: batch.senderId,
                receiverId: recipient.recipientId,
                anonymousName: emotion.anonymousName,
                senderPublicAtSend: emotion.senderPublicAtSend,
                title: emotion.title,
                content: emotion.content,
                hiddenAt: new Date(),
              });
          if (!recipient.historyId)
            await manager
              .getRepository(EmotionRecipient)
              .update({ id: recipient.id }, { historyId: history.id });
          const emitted = await this.presence.emitToUser(
            recipient.recipientId,
            'receiveEmotion',
            {
              id: history.id,
              emotionId: emotion.id,
              recipientId: recipient.id,
              eventId: log.dedupeKey,
              anonymousName: emotion.senderPublicAtSend
                ? emotion.anonymousName
                : '익명 사용자',
              title: emotion.title,
              content: emotion.content,
              createdAt: history.createdAt,
            },
            receiver!.authVersion,
          );
          if (!emitted) {
            reason = 'RECIPIENT_DISCONNECTED';
          } else {
            await manager
              .getRepository(EmotionHistory)
              .update({ id: history.id }, { hiddenAt: null });
          }
        }
        const sentAt = reason ? null : new Date();
        await manager
          .getRepository(EmotionRecipient)
          .update(
            { id: recipient.id },
            { status: reason ? 'failed' : 'sent', deliveredAt: sentAt },
          );
        await manager.getRepository(EmotionSendLog).update(
          { id: log.id },
          {
            status: reason ? 'failed' : 'sent',
            attemptCount: log.attemptCount + 1,
            errorMessage: reason,
            sentAt,
          },
        );
        if (!reason) {
          // Persist cooldown with each successful delivery, before final batch completion.
          await manager.getRepository(EmotionDispatch).update(
            { id: batch.id },
            {
              nextAvailableAt: new Date(
                Math.ceil((Date.now() + batch.cooldownSeconds * 1000) / 1000) *
                  1000,
              ),
            },
          );
        }
      });
    }
    await this.db
      .getRepository(EmotionDispatch)
      .update({ id }, { status: 'completed' });
  }
  async result(id: number, userId: string) {
    const batch = await this.db
      .getRepository(EmotionDispatch)
      .findOneBy({ id, senderId: userId });
    if (!batch) throw new NotFoundException();
    const recipients = batch.emotionId
      ? await this.db
          .getRepository(EmotionRecipient)
          .findBy({ emotionId: batch.emotionId })
      : [];
    const success = recipients.filter(
      (r) => r.status === 'sent' || r.status === 'read',
    ).length;
    const logs = recipients.length
      ? await this.db
          .getRepository(EmotionSendLog)
          .findBy({ emotionRecipientId: In(recipients.map((r) => r.id)) })
      : [];
    return {
      dispatchId: batch.id,
      emotionId: batch.emotionId,
      status: batch.status,
      requestedCount: batch.requestedCount,
      deliveredCount: success,
      failedCount:
        batch.status === 'completed'
          ? batch.requestedCount - success
          : recipients.filter((r) => r.status === 'failed').length,
      pendingCount:
        batch.status === 'processing'
          ? recipients.filter((r) => r.status === 'pending').length
          : 0,
      failureReasons: [
        ...new Set(
          [batch.failureReason, ...logs.map((l) => l.errorMessage)].filter(
            Boolean,
          ),
        ),
      ],
      nextAvailableAt: batch.nextAvailableAt,
    };
  }
}
