import { SafetyService } from '../safety/safety.service.js';
import { IsNull } from 'typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { EmotionHistoryComment } from './entities/emotion-history-comment.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';
import { EmotionsService } from './emotions.service.js';

describe('EmotionsService history and discussion access', () => {
  let service: EmotionsService;
  let history: EmotionHistory;
  let comment: EmotionHistoryComment;
  let foundHistory: EmotionHistory | null;
  let foundComment: EmotionHistoryComment | null;

  const historyRepository = {
    find: vi.fn(async () => [history]),
    findOne: vi.fn(async () => foundHistory),
    save: vi.fn(async (value: EmotionHistory) => value),
    remove: vi.fn(async (value: EmotionHistory) => value),
  };
  const commentRepository = {
    create: vi.fn((values: Partial<EmotionHistoryComment>) =>
      Object.assign({}, values),
    ),
    find: vi.fn(async () => [comment]),
    findOne: vi.fn(async () => foundComment),
    save: vi.fn(async (value: EmotionHistoryComment) => value),
    remove: vi.fn(async (value: EmotionHistoryComment) => value),
  };

  beforeEach(async () => {
    history = {
      id: 1,
      senderId: 'sender',
      receiverId: 'receiver',
      anonymousName: '별',
      senderPublicAtSend: false,
      title: '받은 감정',
      content: '원문',
      note: '나만의 메모',
      createdAt: new Date(),
      updatedAt: new Date(),
      comments: [],
      hiddenAt: null,
    };
    comment = {
      id: 2,
      historyId: history.id,
      history,
      authorId: 'sender',
      content: '댓글',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    foundHistory = history;
    foundComment = comment;
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmotionsService,
        {
          provide: SafetyService,
          useValue: {
            blockedUserIds: vi.fn().mockResolvedValue([]),
            assertInteraction: vi.fn(),
            assertLegacyReceipt: vi.fn(),
          },
        },
        {
          provide: getRepositoryToken(EmotionHistory),
          useValue: historyRepository,
        },
        {
          provide: getRepositoryToken(EmotionHistoryComment),
          useValue: commentRepository,
        },
      ],
    }).compile();

    service = module.get<EmotionsService>(EmotionsService);
  });

  it('lists only history received by the authenticated user', async () => {
    await service.findReceived('receiver');

    expect(historyRepository.find).toHaveBeenCalledWith({
      where: { receiverId: 'receiver', hiddenAt: IsNull() },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: 0,
      take: 20,
    });
  });

  it('lists only history sent by the authenticated user', async () => {
    const sentHistory = await service.findSent('sender');

    expect(historyRepository.find).toHaveBeenCalledWith({
      where: { senderId: 'sender' },
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: 0,
      take: 20,
    });
    expect(sentHistory[0]).not.toHaveProperty('note');
    expect(sentHistory[0]).not.toHaveProperty('senderId');
    expect(sentHistory[0]).not.toHaveProperty('receiverId');
    expect(sentHistory[0].anonymousName).toBe('익명 사용자');
  });

  it('allows both participants to read the thread but keeps notes private', async () => {
    const receiverThread = await service.findThread(1, 'receiver');
    expect(receiverThread.history.note).toBe('나만의 메모');

    const senderThread = await service.findThread(1, 'sender');
    expect(senderThread.history.note).toBeNull();
    expect(senderThread.comments).toEqual([
      {
        id: comment.id,
        authorName: '나',
        isMine: true,
        content: comment.content,
        createdAt: comment.createdAt,
        updatedAt: comment.updatedAt,
      },
    ]);
    expect(senderThread.comments[0]).not.toHaveProperty('authorId');
    expect(senderThread.history).not.toHaveProperty('senderId');
    expect(senderThread.history).not.toHaveProperty('receiverId');

    await expect(service.findThread(1, 'outsider')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(commentRepository.find).toHaveBeenCalledTimes(2);
  });

  it('allows only the recipient to update a private note or delete history', async () => {
    foundHistory = null;
    await expect(
      service.updateNote(1, { note: '수정' }, 'sender'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeHistory(1, 'sender')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(historyRepository.save).not.toHaveBeenCalled();
    expect(historyRepository.remove).not.toHaveBeenCalled();

    foundHistory = history;
    await service.updateNote(1, { note: '새 메모' }, 'receiver');
    expect(history.note).toBe('새 메모');
    expect(historyRepository.findOne).toHaveBeenLastCalledWith({
      where: { id: 1, receiverId: 'receiver' },
    });
  });

  it('allows only participants to add comments', async () => {
    await expect(
      service.addComment(1, { content: '댓글' }, 'outsider'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(commentRepository.save).not.toHaveBeenCalled();

    await service.addComment(1, { content: '댓글' }, 'receiver');
    expect(commentRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ authorId: 'receiver', historyId: 1 }),
    );
  });

  it('allows only the comment author to edit or delete a comment', async () => {
    await expect(
      service.updateComment(1, 2, { content: '수정' }, 'receiver'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.removeComment(1, 2, 'receiver'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(commentRepository.save).not.toHaveBeenCalled();
    expect(commentRepository.remove).not.toHaveBeenCalled();

    await service.updateComment(1, 2, { content: '수정' }, 'sender');
    expect(comment.content).toBe('수정');
  });
});
