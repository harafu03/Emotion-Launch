import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Board } from './entities/board.entity.js';
import { BoardComment } from './entities/board-comment.entity.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';
import { ListBoardsDto } from './dto/list-boards.dto.js';
import { PageDto, TextDto, pageResult } from '../common/api.dto.js';
import { SafetyService } from '../safety/safety.service.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
@Injectable()
export class BoardsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly safety: SafetyService,
  ) {}
  private publicPost(board: Board, viewer: string) {
    return {
      id: board.id,
      type: board.type,
      title: board.title,
      content: board.content,
      authorName: board.type === 'anonymous' ? '익명 사용자' : board.author,
      ...(board.type === 'general' ? { author: board.author } : {}),
      isMine: board.author === viewer,
      createdAt: board.createdAt,
      updatedAt: board.updatedAt,
    };
  }
  private async load(id: number, viewer: string) {
    const post = await this.db.getRepository(Board).findOneBy({ id });
    if (!post) throw new NotFoundException('게시글을 찾을 수 없습니다.');
    await this.safety.assertInteraction(viewer, post.author);
    return post;
  }
  async create(dto: CreateBoardDto, author: string) {
    const repo = this.db.getRepository(Board);
    return this.publicPost(
      await repo.save(
        repo.create({
          title: dto.title,
          content: dto.content,
          type: dto.type,
          author,
        }),
      ),
      author,
    );
  }
  async findAll(query: ListBoardsDto, viewer: string) {
    const qb = this.db.getRepository(Board).createQueryBuilder('b');
    if (query.type) qb.andWhere('b.type = :type', { type: query.type });
    if (query.search)
      qb.andWhere(
        "(b.title LIKE :search ESCAPE '!' OR b.content LIKE :search ESCAPE '!')",
        {
          search: `%${query.search.replace(/[!%_]/g, (c) => `!${c}`)}%`,
        },
      );
    const blocked = qb
      .subQuery()
      .select('1')
      .from(UserBlock, 'block')
      .where(
        '(block.blockerId = :viewer AND block.blockedUserId = b.author) OR (block.blockedUserId = :viewer AND block.blockerId = b.author)',
      )
      .getQuery();
    qb.andWhere(`NOT EXISTS ${blocked}`, { viewer });
    const [rows, total] = await qb
      .orderBy('b.createdAt', 'DESC')
      .addOrderBy('b.id', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return pageResult(
      rows.map((row) => this.publicPost(row, viewer)),
      total,
      query,
    );
  }
  async findOne(id: number, viewer: string) {
    return this.publicPost(await this.load(id, viewer), viewer);
  }
  async update(id: number, dto: UpdateBoardDto, userId: string) {
    if (dto.title === undefined && dto.content === undefined)
      throw new BadRequestException('변경할 값을 입력하세요.');
    const post = await this.load(id, userId);
    if (post.author !== userId)
      throw new ForbiddenException('작성자만 수정할 수 있습니다.');
    await this.db.getRepository(Board).update(
      { id, author: userId },
      {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
      },
    );
    return this.findOne(id, userId);
  }
  async remove(id: number, userId: string) {
    const post = await this.load(id, userId);
    if (post.author !== userId)
      throw new ForbiddenException('작성자만 삭제할 수 있습니다.');
    await this.db.getRepository(Board).delete({ id, author: userId });
    return { deleted: true };
  }
  private publicComment(comment: BoardComment, post: Board, viewer: string) {
    return {
      id: comment.id,
      content: comment.content,
      authorName: post.type === 'anonymous' ? '익명 사용자' : comment.authorId,
      isMine: comment.authorId === viewer,
      createdAt: comment.createdAt,
      updatedAt: comment.updatedAt,
    };
  }
  async comments(id: number, viewer: string, query: PageDto) {
    const post = await this.load(id, viewer);
    const qb = this.db
      .getRepository(BoardComment)
      .createQueryBuilder('c')
      .where('c.boardId = :id', { id });
    const blocked = qb
      .subQuery()
      .select('1')
      .from(UserBlock, 'block')
      .where(
        '(block.blockerId = :viewer AND block.blockedUserId = c.authorId) OR (block.blockedUserId = :viewer AND block.blockerId = c.authorId)',
      )
      .getQuery();
    const [rows, total] = await qb
      .andWhere(`NOT EXISTS ${blocked}`, { viewer })
      .orderBy('c.id', 'ASC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();
    return pageResult(
      rows.map((row) => this.publicComment(row, post, viewer)),
      total,
      query,
    );
  }
  async addComment(id: number, dto: TextDto, viewer: string) {
    const post = await this.load(id, viewer);
    return this.db.transaction(async (manager) => {
      await this.safety.lockUsers(manager, [viewer, post.author]);
      await this.safety.assertInteraction(viewer, post.author, manager);
      const repo = manager.getRepository(BoardComment);
      return this.publicComment(
        await repo.save(
          repo.create({ boardId: id, authorId: viewer, content: dto.content }),
        ),
        post,
        viewer,
      );
    });
  }
  async editComment(
    id: number,
    commentId: number,
    viewer: string,
    dto?: TextDto,
  ) {
    const post = await this.load(id, viewer);
    const repo = this.db.getRepository(BoardComment);
    const comment = await repo.findOneBy({ id: commentId, boardId: id });
    if (!comment) throw new NotFoundException();
    if (comment.authorId !== viewer) throw new ForbiddenException();
    if (!dto) {
      await repo.delete({ id: commentId, authorId: viewer });
      return { deleted: true };
    }
    await repo.update(
      { id: commentId, authorId: viewer },
      { content: dto.content },
    );
    comment.content = dto.content;
    return this.publicComment(comment, post, viewer);
  }
}
