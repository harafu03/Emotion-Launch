import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { CreateEmotionCommentDto } from './dto/create-emotion-comment.dto.js';
import { UpdateEmotionCommentDto } from './dto/update-emotion-comment.dto.js';
import { UpdateEmotionHistoryDto } from './dto/update-emotion-history.dto.js';
import { EmotionComment } from './entities/emotion-comment.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';

@Injectable()
export class EmotionsService {
  constructor(
    @InjectRepository(EmotionHistory)
    private readonly historyRepository: Repository<EmotionHistory>,
    @InjectRepository(EmotionComment)
    private readonly commentRepository: Repository<EmotionComment>,
  ) {}

  async findReceived(receiverId: string): Promise<EmotionHistory[]> {
    return await this.historyRepository.find({
      where: { receiverId },
      order: { createdAt: 'DESC' },
    });
  }

  async findSent(senderId: string): Promise<
    Array<
      Pick<
        EmotionHistory,
        | 'id'
        | 'senderId'
        | 'receiverId'
        | 'anonymousName'
        | 'title'
        | 'content'
        | 'createdAt'
        | 'updatedAt'
      >
    >
  > {
    const histories = await this.historyRepository.find({
      where: { senderId },
      order: { createdAt: 'DESC' },
    });

    return histories.map((history) => ({
      id: history.id,
      senderId: history.senderId,
      receiverId: history.receiverId,
      anonymousName: history.anonymousName,
      title: history.title,
      content: history.content,
      createdAt: history.createdAt,
      updatedAt: history.updatedAt,
    }));
  }

  async findThread(id: number, userId: string) {
    const history = await this.findAccessibleHistory(id, userId);
    const comments = await this.commentRepository.find({
      where: { historyId: id },
      order: { createdAt: 'ASC' },
    });
    const isReceiver = history.receiverId === userId;

    return {
      history: {
        id: history.id,
        senderId: history.senderId,
        receiverId: history.receiverId,
        anonymousName: history.anonymousName,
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
  ): Promise<EmotionHistory> {
    const history = await this.historyRepository.findOne({
      where: { id, receiverId },
    });
    if (!history) {
      throw new NotFoundException('받은 감정 기록을 찾을 수 없습니다.');
    }

    if (dto.note !== undefined) history.note = dto.note;
    return await this.historyRepository.save(history);
  }

  async removeHistory(id: number, receiverId: string): Promise<void> {
    const history = await this.historyRepository.findOne({
      where: { id, receiverId },
    });
    if (!history) {
      throw new NotFoundException('받은 감정 기록을 찾을 수 없습니다.');
    }

    await this.historyRepository.remove(history);
  }

  async addComment(
    historyId: number,
    dto: CreateEmotionCommentDto,
    userId: string,
  ): Promise<EmotionComment> {
    const history = await this.findAccessibleHistory(historyId, userId);
    const comment = this.commentRepository.create({
      historyId,
      history,
      authorId: userId,
      content: dto.content,
    });
    return await this.commentRepository.save(comment);
  }

  async updateComment(
    historyId: number,
    commentId: number,
    dto: UpdateEmotionCommentDto,
    userId: string,
  ): Promise<EmotionComment> {
    await this.findAccessibleHistory(historyId, userId);
    const comment = await this.findComment(historyId, commentId);
    this.assertCommentAuthor(comment, userId);

    Object.assign(comment, dto);
    return await this.commentRepository.save(comment);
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

    return history;
  }

  private async findComment(
    historyId: number,
    commentId: number,
  ): Promise<EmotionComment> {
    const comment = await this.commentRepository.findOne({
      where: { id: commentId, historyId },
    });
    if (!comment) {
      throw new NotFoundException('댓글을 찾을 수 없습니다.');
    }

    return comment;
  }

  private assertCommentAuthor(
    comment: EmotionComment,
    userId: string,
  ): void {
    if (comment.authorId !== userId) {
      throw new ForbiddenException('댓글 작성자만 수정하거나 삭제할 수 있습니다.');
    }
  }
}
