import { ForbiddenException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import type { SafetyService } from '../safety/safety.service.js';
import { Board } from './entities/board.entity.js';
import { BoardsService } from './boards.service.js';
describe('BoardsService ownership and response privacy', () => {
  let service: BoardsService;
  let board: Board;
  const repo = {
    create: vi.fn((values: Partial<Board>) =>
      Object.assign(new Board(), values),
    ),
    save: vi.fn(async (value: Board) => value),
    findOneBy: vi.fn(async () => board),
    update: vi.fn(async (_where: unknown, changes: Partial<Board>) => {
      Object.assign(board, changes);
      return { affected: 1 };
    }),
    delete: vi.fn(async () => ({ affected: 1 })),
  };
  beforeEach(() => {
    vi.clearAllMocks();
    board = Object.assign(new Board(), {
      id: 1,
      type: 'anonymous',
      title: 'Original',
      content: 'Content',
      author: 'owner',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    service = new BoardsService(
      { getRepository: () => repo } as unknown as DataSource,
      { assertInteraction: vi.fn() } as unknown as SafetyService,
    );
  });
  it('does not disclose anonymous author IDs on create or read', async () => {
    const created = await service.create(
      { type: 'anonymous', title: 'New', content: 'Content' },
      'owner',
    );
    expect(created).not.toHaveProperty('author');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ author: 'owner' }),
    );
    const read = await service.findOne(1, 'other');
    expect(read).not.toHaveProperty('author');
    expect(read.isMine).toBe(false);
  });
  it('only updates supplied content fields after checking ownership', async () => {
    await expect(
      service.update(1, { title: 'Changed' }, 'other'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.update).not.toHaveBeenCalled();
    await service.update(
      1,
      { title: 'Changed', author: 'forged' } as { title: string },
      'owner',
    );
    expect(board.author).toBe('owner');
    expect(repo.update).toHaveBeenCalledWith(
      { id: 1, author: 'owner' },
      { title: 'Changed' },
    );
  });
  it('permits only the author to delete', async () => {
    await expect(service.remove(1, 'other')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repo.delete).not.toHaveBeenCalled();
    await service.remove(1, 'owner');
    expect(repo.delete).toHaveBeenCalledWith({ id: 1, author: 'owner' });
  });
});
