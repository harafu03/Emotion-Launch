import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { PageDto, TextDto } from '../common/api.dto.js';
import { BoardsService } from './boards.service.js';
import { SafetyService } from '../safety/safety.service.js';
import { ReportPostDto } from './dto/report-post.dto.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';
import { ListBoardsDto } from './dto/list-boards.dto.js';
@Controller('boards')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class BoardsController {
  constructor(
    private readonly service: BoardsService,
    private readonly safety: SafetyService,
  ) {}
  @Post() create(
    @Body() dto: CreateBoardDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.create(dto, u.userId);
  }
  @Get() list(@Query() q: ListBoardsDto, @CurrentUser() u: { userId: string }) {
    return this.service.findAll(q, u.userId);
  }
  @Get(':id') get(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.findOne(id, u.userId);
  }
  @Patch(':id') edit(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBoardDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.update(id, dto, u.userId);
  }
  @Delete(':id') remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.remove(id, u.userId);
  }
  @Get(':id/comments') comments(
    @Param('id', ParseIntPipe) id: number,
    @Query() q: PageDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.comments(id, u.userId, q);
  }
  @Post(':id/comments') comment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TextDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.addComment(id, dto, u.userId);
  }
  @Patch(':id/comments/:commentId') editComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) cid: number,
    @Body() dto: TextDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.editComment(id, cid, u.userId, dto);
  }
  @Delete(':id/comments/:commentId') deleteComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) cid: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.editComment(id, cid, u.userId);
  }
  @Post(':id/reports') report(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReportPostDto,
    @CurrentUser() u: { userId: string },
  ) {
    return this.safety.report(u.userId, {
      reason: dto.reason,
      description: dto.description,
      targetType: 'post',
      targetId: String(id),
    });
  }
}
