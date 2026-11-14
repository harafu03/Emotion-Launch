import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { Board } from './entities/board.entity.js';
import { BoardsService } from './boards.service.js';

describe('BoardsService ownership', () => {
  let service: BoardsService;
  let board: Board;

  const boardRepository = {
    create: vi.fn((values: Partial<Board>) => ({ ...board, ...values })),
    save: vi.fn((value: Board) => Promise.resolve(value)),
    find: vi.fn(() => Promise.resolve([])),
    findOne: vi.fn(() => Promise.resolve(board)),
    remove: vi.fn((value: Board) => Promise.resolve(value)),
  };

  beforeEach(async () => {
    board = {
      id: 1,
      title: 'Original',
      content: 'Content',
      author: 'owner',
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    vi.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BoardsService,
        { provide: getRepositoryToken(Board), useValue: boardRepository },
      ],
    }).compile();

    service = module.get<BoardsService>(BoardsService);
  });

  it('uses the authenticated user as the author when creating a post', async () => {
    const created = await service.create(
      { title: 'New post', content: 'Content' },
      'owner',
    );

    expect(created.author).toBe('owner');
  });

  it('rejects edits by another user and preserves the original author', async () => {
    await expect(
      service.update(1, { title: 'Changed' }, 'another-user'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(boardRepository.save).not.toHaveBeenCalled();

    const updateWithChangedAuthor = {
      title: 'Changed',
      author: 'another-user',
    };
    await service.update(1, updateWithChangedAuthor, 'owner');
    expect(board.title).toBe('Changed');
    expect(board.author).toBe('owner');
  });

  it('rejects deletion by another user', async () => {
    await expect(service.remove(1, 'another-user')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(boardRepository.remove).not.toHaveBeenCalled();

    await service.remove(1, 'owner');
    expect(boardRepository.remove).toHaveBeenCalledWith(board);
  });
});
