import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Raw } from 'typeorm';
import type { EntityTarget, FindManyOptions, ObjectLiteral } from 'typeorm';
import { Board } from '../boards/entities/board.entity.js';
import { BoardComment } from '../boards/entities/board-comment.entity.js';
import { Post } from '../boards/entities/post.entity.js';
import { AdminPageDto, pageResult, PageDto } from '../common/api.dto.js';
import { Conversation } from '../emotions/entities/conversation.entity.js';
import { ConversationMessage } from '../emotions/entities/conversation-message.entity.js';
import { Emotion } from '../emotions/entities/emotion.entity.js';
import { EmotionComment } from '../emotions/entities/emotion-comment.entity.js';
import { EmotionHistory } from '../emotions/entities/emotion-history.entity.js';
import { EmotionHistoryComment } from '../emotions/entities/emotion-history-comment.entity.js';
import { User } from '../users/entities/user.entity.js';

export enum AdminCollection {
  Users = 'users',
  Conversations = 'conversations',
  BoardComments = 'board-comments',
  EmotionComments = 'emotion-comments',
  HistoryComments = 'history-comments',
  Boards = 'boards',
  Posts = 'posts',
  Emotions = 'emotions',
  EmotionHistory = 'emotion-history',
}

@Injectable()
export class AdminDashboardService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  list(collection: AdminCollection, page: AdminPageDto) {
    switch (collection) {
      case AdminCollection.Users: {
        const search = page.search
          ? Raw<string>((column) => `LOCATE(:name, ${column}) > 0`, {
              name: page.search,
            })
          : undefined;
        return this.paginate(User, page, {
          select: {
            userId: true,
            nickname: true,
            role: true,
            createdAt: true,
            deletedAt: true,
            suspendedAt: true,
          },
          where: search
            ? [{ userId: search }, { nickname: search }]
            : undefined,
          order: { createdAt: 'DESC', userId: 'ASC' },
        });
      }
      case AdminCollection.Conversations:
        return this.paginate(Conversation, page, { order: { id: 'DESC' } });
      case AdminCollection.BoardComments:
        return this.paginate(BoardComment, page, { order: { id: 'DESC' } });
      case AdminCollection.EmotionComments:
        return this.paginate(EmotionComment, page, { order: { id: 'DESC' } });
      case AdminCollection.HistoryComments:
        return this.paginate(EmotionHistoryComment, page, {
          order: { id: 'DESC' },
        });
      case AdminCollection.Boards:
        return this.paginate(Board, page, { order: { id: 'DESC' } });
      case AdminCollection.Posts:
        return this.paginate(Post, page, { order: { id: 'DESC' } });
      case AdminCollection.Emotions:
        return this.paginate(Emotion, page, { order: { id: 'DESC' } });
      case AdminCollection.EmotionHistory:
        return this.paginate(EmotionHistory, page, { order: { id: 'DESC' } });
    }
  }

  messages(conversationId: number, page: PageDto) {
    return this.paginate(ConversationMessage, page, {
      where: { conversationId },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        content: true,
        createdAt: true,
      },
      order: { id: 'ASC' },
    });
  }

  revokeSessions(userId: string) {
    return this.invalidateSessions(userId, false);
  }

  suspendUser(userId: string) {
    return this.invalidateSessions(userId, true);
  }

  private async invalidateSessions(userId: string, suspend: boolean) {
    const result = await this.db.getRepository(User).update(
      { userId, role: 'user', deletedAt: IsNull(), suspendedAt: IsNull() },
      {
        ...(suspend ? { suspendedAt: new Date() } : {}),
        refreshTokenHash: null,
        refreshTokenExpiresAt: null,
        authVersion: () => '`auth_version` + 1',
      },
    );
    if (!result.affected)
      throw new NotFoundException(
        suspend
          ? '비활성화할 수 있는 사용자 계정을 찾을 수 없습니다.'
          : '세션을 종료할 수 있는 사용자 계정을 찾을 수 없습니다.',
      );
    return { userId };
  }

  async reactivateUser(userId: string) {
    const result = await this.db.getRepository(User).update(
      {
        userId,
        role: 'user',
        deletedAt: IsNull(),
        suspendedAt: Not(IsNull()),
      },
      { suspendedAt: null },
    );
    if (!result.affected)
      throw new NotFoundException(
        '비활성 상태인 일반 사용자 계정을 찾을 수 없습니다.',
      );
    return { userId };
  }

  private async paginate<T extends ObjectLiteral>(
    entity: EntityTarget<T>,
    page: PageDto,
    options: FindManyOptions<T>,
  ) {
    const repository = this.db.getRepository(entity);
    const [items, total] = await Promise.all([
      repository.find({
        ...options,
        skip: (page.page - 1) * page.limit,
        take: page.limit,
      }),
      repository.count({ where: options.where }),
    ]);
    return pageResult(items, total, page);
  }
}
