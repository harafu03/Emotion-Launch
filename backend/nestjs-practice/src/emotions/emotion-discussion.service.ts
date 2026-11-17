import { ReactionDto } from './dto/reaction.dto.js';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import { SafetyService } from '../safety/safety.service.js';
import { CommentDto, PageDto, TextDto, pageResult } from '../common/api.dto.js';
import { EmotionComment } from './entities/emotion-comment.entity.js';
import { EmotionReaction } from './entities/emotion-reaction.entity.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
@Injectable()
export class EmotionDiscussionService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly safety: SafetyService,
  ) {}
  private view(c: EmotionComment, viewer: string) {
    return {
      id: c.id,
      parentId: c.parentId,
      content: c.deletedAt ? null : c.content,
      deleted: !!c.deletedAt,
      authorName: c.authorId === viewer ? '나' : '익명 사용자',
      isMine: c.authorId === viewer,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }
  async comments(id: number, viewer: string, page: PageDto) {
    await this.safety.emotionAccess(id, viewer);
    const qb = this.db
      .getRepository(EmotionComment)
      .createQueryBuilder('c')
      .where('c.emotionId = :id', { id });
    const blocked = qb
      .subQuery()
      .select('1')
      .from(UserBlock, 'b')
      .where(
        '(b.blockerId = :viewer AND b.blockedUserId = c.authorId) OR (b.blockedUserId = :viewer AND b.blockerId = c.authorId)',
      )
      .getQuery();
    const [rows, count] = await qb
      .andWhere(`NOT EXISTS ${blocked}`, { viewer })
      .orderBy('c.id', 'ASC')
      .skip((page.page - 1) * page.limit)
      .take(page.limit)
      .getManyAndCount();
    return pageResult(
      rows.map((r) => this.view(r, viewer)),
      count,
      page,
    );
  }
  async add(id: number, viewer: string, dto: CommentDto) {
    const emotion = await this.safety.emotionAccess(id, viewer);
    return this.db.transaction(async (manager) => {
      await this.safety.lockUsers(manager, [emotion.authorId, viewer]);
      await this.safety.emotionAccess(id, viewer, manager);
      if (dto.parentId) {
        const parent = await manager
          .getRepository(EmotionComment)
          .findOneBy({ id: dto.parentId, emotionId: id, deletedAt: IsNull() });
        if (!parent)
          throw new BadRequestException(
            '같은 감정의 댓글에만 답글을 작성할 수 있습니다.',
          );
        await this.safety.assertInteraction(viewer, parent.authorId, manager);
      }
      const c = await manager.getRepository(EmotionComment).save({
        emotionId: id,
        authorId: viewer,
        content: dto.content,
        parentId: dto.parentId ?? null,
      });
      return this.view(c, viewer);
    });
  }
  async edit(id: number, cid: number, viewer: string, dto?: TextDto) {
    await this.safety.emotionAccess(id, viewer);
    const repo = this.db.getRepository(EmotionComment);
    const c = await repo.findOneBy({
      id: cid,
      emotionId: id,
      deletedAt: IsNull(),
    });
    if (!c) throw new NotFoundException();
    if (c.authorId !== viewer)
      throw new ForbiddenException(
        '댓글 작성자만 수정하거나 삭제할 수 있습니다.',
      );
    if (dto) {
      await repo.update(
        { id: cid, authorId: viewer },
        { content: dto.content },
      );
      c.content = dto.content;
      return this.view(c, viewer);
    }
    await repo.update(
      { id: cid, authorId: viewer },
      { deletedAt: new Date(), content: '' },
    );
    return { deleted: true };
  }
  async react(id: number, viewer: string, dto?: ReactionDto) {
    await this.safety.emotionAccess(id, viewer);
    const repo = this.db.getRepository(EmotionReaction);
    if (dto)
      await repo.upsert(
        { emotionId: id, userId: viewer, reactionType: dto.reactionType },
        ['emotionId', 'userId'],
      );
    else await repo.delete({ emotionId: id, userId: viewer });
    return this.reactions(id, viewer);
  }
  async reactions(id: number, viewer: string) {
    await this.safety.emotionAccess(id, viewer);
    const counts = await this.db
      .getRepository(EmotionReaction)
      .createQueryBuilder('r')
      .select('r.reactionType', 'reactionType')
      .addSelect('COUNT(*)', 'count')
      .where('r.emotionId = :id', { id })
      .groupBy('r.reactionType')
      .getRawMany<{ reactionType: string; count: string }>();
    const mine = await this.db
      .getRepository(EmotionReaction)
      .findOneBy({ emotionId: id, userId: viewer });
    return {
      counts: counts.map((c) => ({
        reactionType: c.reactionType,
        count: Number(c.count),
      })),
      myReaction: mine?.reactionType ?? null,
    };
  }
}
