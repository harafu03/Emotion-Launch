import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { Report } from '../users/entities/report.entity.js';
import { Board } from '../boards/entities/board.entity.js';
import { BoardComment } from '../boards/entities/board-comment.entity.js';
import { Emotion } from '../emotions/entities/emotion.entity.js';
import { EmotionRecipient } from '../emotions/entities/emotion-recipient.entity.js';
import { EmotionComment } from '../emotions/entities/emotion-comment.entity.js';
import { Conversation } from '../emotions/entities/conversation.entity.js';
import {
  PageDto,
  pageResult,
  ReportDto,
  ReviewReportDto,
} from '../common/api.dto.js';

@Injectable()
export class SafetyService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  async blockedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.db.getRepository(UserBlock).find({
      where: [{ blockerId: userId }, { blockedUserId: userId }],
    });
    return [
      ...new Set(
        blocks.map((b) =>
          b.blockerId === userId ? b.blockedUserId : b.blockerId,
        ),
      ),
    ];
  }
  async assertInteraction(a: string, b: string, manager = this.db.manager) {
    if (a === b) return;
    const blocked = await manager.getRepository(UserBlock).exists({
      where: [
        { blockerId: a, blockedUserId: b },
        { blockerId: b, blockedUserId: a },
      ],
    });
    const active = await manager
      .getRepository(User)
      .exists({ where: { userId: b, deletedAt: IsNull() } });
    if (blocked || !active)
      throw new ForbiddenException('상호작용할 수 없는 사용자입니다.');
  }
  async lockUsers(manager: EntityManager, ids: string[]) {
    return manager
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.deletedAt')
      .where('u.userId IN (:...ids)', { ids: [...new Set(ids)].sort() })
      .orderBy('u.userId', 'ASC')
      .setLock('pessimistic_write')
      .getMany();
  }
  async block(userId: string, targetId: string) {
    if (userId === targetId)
      throw new BadRequestException('자신을 차단할 수 없습니다.');
    return this.db.transaction(async (manager) => {
      const users = await this.lockUsers(manager, [userId, targetId]);
      if (!users.some((u) => u.userId === targetId && !u.deletedAt))
        throw new NotFoundException();
      await manager
        .getRepository(UserBlock)
        .upsert({ blockerId: userId, blockedUserId: targetId }, [
          'blockerId',
          'blockedUserId',
        ]);
      return { blocked: true };
    });
  }
  async unblock(userId: string, targetId: string) {
    await this.db.transaction(async (manager) => {
      await this.lockUsers(manager, [userId, targetId]);
      await manager
        .getRepository(UserBlock)
        .delete({ blockerId: userId, blockedUserId: targetId });
    });
    return { blocked: false };
  }
  async blocks(userId: string, page: PageDto) {
    const [rows, count] = await this.db.getRepository(UserBlock).findAndCount({
      where: { blockerId: userId },
      order: { id: 'DESC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });
    return pageResult(
      rows.map((row) => ({
        id: row.id,
        blockedUserId: row.blockedUserId,
        createdAt: row.createdAt,
      })),
      count,
      page,
    );
  }
  async emotionAccess(
    emotionId: number,
    userId: string,
    manager = this.db.manager,
    checkInteraction = true,
  ) {
    const emotion = await manager
      .getRepository(Emotion)
      .findOneBy({ id: emotionId });
    if (!emotion) throw new NotFoundException();
    if (
      emotion.authorId !== userId &&
      !(await manager.getRepository(EmotionRecipient).exists({
        where: [
          { emotionId, recipientId: userId, status: 'sent' },
          { emotionId, recipientId: userId, status: 'read' },
        ],
      }))
    )
      throw new NotFoundException('감정에 접근할 수 없습니다.');
    if (checkInteraction)
      await this.assertInteraction(userId, emotion.authorId, manager);
    return emotion;
  }
  async assertLegacyReceipt(historyId: number, receiverId: string) {
    const recipient = await this.db
      .getRepository(EmotionRecipient)
      .findOneBy({ historyId, recipientId: receiverId });
    if (recipient && recipient.status !== 'sent' && recipient.status !== 'read')
      throw new NotFoundException('아직 전달되지 않은 감정입니다.');
  }
  async report(userId: string, dto: ReportDto) {
    let reportedUserId: string;
    const id = Number(dto.targetId);
    if (dto.targetType !== 'user' && (!Number.isSafeInteger(id) || id < 1))
      throw new BadRequestException();
    switch (dto.targetType) {
      case 'user': {
        const user = await this.db
          .getRepository(User)
          .findOneBy({ userId: dto.targetId, deletedAt: IsNull() });
        if (!user) throw new NotFoundException();
        reportedUserId = user.userId;
        break;
      }
      case 'post': {
        const post = await this.db.getRepository(Board).findOneBy({ id });
        if (!post) throw new NotFoundException();
        reportedUserId = post.author;
        break;
      }
      case 'board_comment': {
        const comment = await this.db
          .getRepository(BoardComment)
          .findOneBy({ id });
        if (!comment) throw new NotFoundException();
        reportedUserId = comment.authorId;
        break;
      }
      case 'emotion':
        reportedUserId = (
          await this.emotionAccess(id, userId, this.db.manager, false)
        ).authorId;
        break;
      case 'comment': {
        const comment = await this.db
          .getRepository(EmotionComment)
          .findOneBy({ id });
        if (!comment) throw new NotFoundException();
        await this.emotionAccess(
          comment.emotionId,
          userId,
          this.db.manager,
          false,
        );
        reportedUserId = comment.authorId;
        break;
      }
      case 'conversation': {
        const conversation = await this.db
          .getRepository(Conversation)
          .findOneBy({ id });
        if (
          !conversation ||
          ![
            conversation.emotionAuthorId,
            conversation.commentAuthorId,
          ].includes(userId)
        )
          throw new NotFoundException();
        reportedUserId =
          conversation.emotionAuthorId === userId
            ? conversation.commentAuthorId
            : conversation.emotionAuthorId;
        break;
      }
      default:
        throw new BadRequestException();
    }
    if (reportedUserId === userId)
      throw new BadRequestException('자신을 신고할 수 없습니다.');
    const report = await this.db.getRepository(Report).save(
      this.db.getRepository(Report).create({
        reporterId: userId,
        reportedUserId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        reason: dto.reason,
        description: dto.description ?? null,
        status: 'pending',
      }),
    );
    return {
      id: report.id,
      status: report.status,
      createdAt: report.createdAt,
    };
  }
  async myReports(userId: string, page: PageDto) {
    const [reports, total] = await this.db.getRepository(Report).findAndCount({
      where: { reporterId: userId },
      order: { id: 'DESC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });
    return pageResult(
      reports.map((r) => ({
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        status: r.status,
        reason: r.reason,
        resolutionReason: r.resolutionReason,
        createdAt: r.createdAt,
      })),
      total,
      page,
    );
  }
  async adminReports(page: PageDto) {
    const [reports, total] = await this.db.getRepository(Report).findAndCount({
      order: { id: 'DESC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });
    return pageResult(reports, total, page);
  }

  async adminReportTarget(id: number) {
    const report = await this.db.getRepository(Report).findOneBy({ id });
    if (!report) throw new NotFoundException('신고를 찾을 수 없습니다.');
    const { targetType, targetId, reason, description } = report;
    const target = await this.findReportTarget(targetType, targetId);
    return { targetType, targetId, reason, description, target };
  }

  private async findReportTarget(type: string, targetId: string) {
    if (type === 'user') {
      return this.db.getRepository(User).findOne({
        where: { userId: targetId },
        select: {
          userId: true,
          nickname: true,
          deletedAt: true,
          suspendedAt: true,
        },
      });
    }
    const id = Number(targetId);
    if (!Number.isSafeInteger(id) || id < 1) return null;

    switch (type) {
      case 'post':
        return this.db.getRepository(Board).findOne({
          where: { id },
          select: { id: true, title: true, content: true, author: true },
        });
      case 'board_comment':
        return this.db.getRepository(BoardComment).findOne({
          where: { id },
          select: { id: true, boardId: true, authorId: true, content: true },
        });
      case 'emotion':
        return this.db.getRepository(Emotion).findOne({
          where: { id },
          select: {
            id: true,
            title: true,
            content: true,
            authorId: true,
            senderDeletedAt: true,
          },
        });
      case 'comment':
        return this.db.getRepository(EmotionComment).findOne({
          where: { id },
          select: {
            id: true,
            emotionId: true,
            authorId: true,
            content: true,
            deletedAt: true,
          },
        });
      case 'conversation':
        return this.db.getRepository(Conversation).findOne({
          where: { id },
          select: {
            id: true,
            emotionAuthorId: true,
            commentAuthorId: true,
            emotionId: true,
          },
        });
      default:
        return null;
    }
  }
  async review(id: number, adminId: string, dto: ReviewReportDto) {
    return this.db.transaction(async (manager) => {
      const reports = manager.getRepository(Report);
      const report = await reports.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!report) throw new NotFoundException();

      let accountSuspended = false;
      if (
        dto.status === 'resolved' &&
        report.status !== 'resolved' &&
        report.reportedUserId
      ) {
        const result = await manager.getRepository(User).update(
          {
            userId: report.reportedUserId,
            role: 'user',
            suspendedAt: IsNull(),
            deletedAt: IsNull(),
          },
          {
            suspendedAt: new Date(),
            refreshTokenHash: null,
            refreshTokenExpiresAt: null,
            authVersion: () => '`auth_version` + 1',
          },
        );
        accountSuspended = result.affected === 1;
      }

      await reports.update(id, {
        status: dto.status,
        resolutionReason: dto.resolutionReason,
        reviewedBy: adminId,
      });
      return {
        id,
        status: dto.status,
        resolutionReason: dto.resolutionReason,
        accountSuspended,
      };
    });
  }
}
