import { SafetyService } from '../safety/safety.service.js';
import { PageDto } from '../common/api.dto.js';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';

import { CreateEmotionCommentDto } from './dto/create-emotion-comment.dto.js';
import { UpdateEmotionCommentDto } from './dto/update-emotion-comment.dto.js';
import { UpdateEmotionHistoryDto } from './dto/update-emotion-history.dto.js';
import { EmotionHistoryComment } from './entities/emotion-history-comment.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';

export interface PublicEmotionComment {
  id: number;
  authorName: string;
  isMine: boolean;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class EmotionsService {
  constructor(
    @InjectRepository(EmotionHistory)
    private readonly historyRepository: Repository<EmotionHistory>,
    @InjectRepository(EmotionHistoryComment)
    private readonly commentRepository: Repository<EmotionHistoryComment>,
    private readonly safety: SafetyService,
  ) {}

  async findReceived(receiverId: string, page = new PageDto()) {
    const blocked = await this.safety.blockedUserIds(receiverId);
    const histories = await this.historyRepository.find({
      where: {
        receiverId,
        hiddenAt: IsNull(),
        ...(blocked.length ? { senderId: Not(In(blocked)) } : {}),
      },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });

    return histories.map((history) => ({
      id: history.id,
      anonymousName: history.senderPublicAtSend
        ? history.anonymousName
        : '익명 사용자',
      title: history.title,
      content: history.content,
      note: history.note,
      createdAt: history.createdAt,
      updatedAt: history.updatedAt,
    }));
  }

  async findSent(
    senderId: string,
    page = new PageDto(),
  ): Promise<
    Array<
      Pick<
        EmotionHistory,
        'id' | 'anonymousName' | 'title' | 'content' | 'createdAt' | 'updatedAt'
      >
    >
  > {
    const histories = await this.historyRepository.find({
      where: { senderId },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });

    return histories.map((history) => ({
      id: history.id,
      anonymousName: history.senderPublicAtSend
        ? history.anonymousName
        : '익명 사용자',
      title: history.title,
      content: history.content,
      createdAt: history.createdAt,
      updatedAt: history.updatedAt,
    }));
  }

  async findThread(id: number, userId: string, page = new PageDto()) {
    const history = await this.findAccessibleHistory(id, userId);
    const storedComments = await this.commentRepository.find({
      where: { historyId: id },
      order: { createdAt: 'ASC', id: 'ASC' },
      skip: (page.page - 1) * page.limit,
      take: page.limit,
    });
    const isReceiver = history.receiverId === userId;
    const comments = storedComments.map((comment) =>
      this.toPublicComment(comment, userId),
    );

    return {
      history: {
        id: history.id,
        anonymousName: history.senderPublicAtSend
          ? history.anonymousName
          : '익명 사용자',
        title: history.title,
        content: history.content,
        note: isReceiver ? history.note : null,
        createdAt: history.createdAt,
        updatedAt: history.updatedAt,
      },
      comments,
    };
  }

  async updateNote(
    id: number,
    dto: UpdateEmotionHistoryDto,
    receiverId: string,
  ) {
    const history = await this.historyRepository.findOne({
      where: { id, receiverId },
    });
    if (!history) {
      throw new NotFoundException('받은 감정 기록을 찾을 수 없습니다.');
    }

    await this.safety.assertLegacyReceipt(history.id, receiverId);
    if (dto.note !== undefined) history.note = dto.note;
    const saved = await this.historyRepository.save(history);
    return { id: saved.id, note: saved.note, updatedAt: saved.updatedAt };
  }

  async removeHistory(id: number, receiverId: string): Promise<void> {
    const history = await this.historyRepository.findOne({
      where: { id, receiverId },
    });
    if (!history) {
      throw new NotFoundException('받은 감정 기록을 찾을 수 없습니다.');
    }

    await this.safety.assertLegacyReceipt(history.id, receiverId);
    history.hiddenAt = new Date();
    await this.historyRepository.save(history);
  }

  async addComment(
    historyId: number,
    dto: CreateEmotionCommentDto,
    userId: string,
  ): Promise<PublicEmotionComment> {
    const history = await this.findAccessibleHistory(historyId, userId);
    const comment = this.commentRepository.create({
      historyId,
      history,
      authorId: userId,
      content: dto.content,
    });
    return this.toPublicComment(
      await this.commentRepository.save(comment),
      userId,
    );
  }

  async updateComment(
    historyId: number,
    commentId: number,
    dto: UpdateEmotionCommentDto,
    userId: string,
  ): Promise<PublicEmotionComment> {
    await this.findAccessibleHistory(historyId, userId);
    const comment = await this.findComment(historyId, commentId);
    this.assertCommentAuthor(comment, userId);

    Object.assign(comment, dto);
    return this.toPublicComment(
      await this.commentRepository.save(comment),
      userId,
    );
  }

  async removeComment(
    historyId: number,
    commentId: number,
    userId: string,
  ): Promise<void> {
    await this.findAccessibleHistory(historyId, userId);
    const comment = await this.findComment(historyId, commentId);
    this.assertCommentAuthor(comment, userId);
    await this.commentRepository.remove(comment);
  }

  private async findAccessibleHistory(
    id: number,
    userId: string,
  ): Promise<EmotionHistory> {
    const history = await this.historyRepository.findOne({ where: { id } });
    if (
      !history ||
      (history.senderId !== userId && history.receiverId !== userId)
    ) {
      throw new NotFoundException('토론을 찾을 수 없습니다.');
    }

    await this.safety.assertInteraction(history.senderId, history.receiverId);
    if (history.receiverId === userId)
      await this.safety.assertLegacyReceipt(history.id, userId);
    return history;
  }

  private async findComment(
    historyId: number,
    commentId: number,
  ): Promise<EmotionHistoryComment> {
    const comment = await this.commentRepository.findOne({
      where: { id: commentId, historyId },
    });
    if (!comment) {
      throw new NotFoundException('댓글을 찾을 수 없습니다.');
    }

    return comment;
  }

  private assertCommentAuthor(
    comment: EmotionHistoryComment,
    userId: string,
  ): void {
    if (comment.authorId !== userId) {
      throw new ForbiddenException(
        '댓글 작성자만 수정하거나 삭제할 수 있습니다.',
      );
    }
  }

  private toPublicComment(
    comment: EmotionHistoryComment,
    viewerId: string,
  ): PublicEmotionComment {
    const isMine = comment.authorId === viewerId;
    return {
      id: comment.id,
      authorName: isMine ? '나' : '익명 사용자',
      isMine,
      content: comment.content,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    };
  }
}
