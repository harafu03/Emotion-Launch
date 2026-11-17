import { WriteRateGuard } from '../common/write-rate.guard.js';
import { PageDto } from '../common/api.dto.js';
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
import { CreateEmotionCommentDto } from './dto/create-emotion-comment.dto.js';
import { UpdateEmotionCommentDto } from './dto/update-emotion-comment.dto.js';
import { UpdateEmotionHistoryDto } from './dto/update-emotion-history.dto.js';
import { EmotionsService } from './emotions.service.js';

@Controller('emotion-history')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class EmotionsController {
  constructor(private readonly emotionsService: EmotionsService) {}

  @Get()
  findReceived(
    @CurrentUser() user: { userId: string },
    @Query() page: PageDto,
  ) {
    return this.emotionsService.findReceived(user.userId, page);
  }

  @Get('sent')
  findSent(@CurrentUser() user: { userId: string }, @Query() page: PageDto) {
    return this.emotionsService.findSent(user.userId, page);
  }

  @Get(':id')
  findThread(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { userId: string },
    @Query() page: PageDto,
  ) {
    return this.emotionsService.findThread(id, user.userId, page);
  }

  @Patch(':id')
  updateNote(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateEmotionHistoryDto,
    @CurrentUser() user: { userId: string },
  ) {
    return this.emotionsService.updateNote(id, dto, user.userId);
  }

  @Delete(':id')
  removeHistory(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { userId: string },
  ) {
    return this.emotionsService.removeHistory(id, user.userId);
  }

  @Post(':id/comments')
  addComment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateEmotionCommentDto,
    @CurrentUser() user: { userId: string },
  ) {
    return this.emotionsService.addComment(id, dto, user.userId);
  }

  @Patch(':id/comments/:commentId')
  updateComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Body() dto: UpdateEmotionCommentDto,
    @CurrentUser() user: { userId: string },
  ) {
    return this.emotionsService.updateComment(id, commentId, dto, user.userId);
  }

  @Delete(':id/comments/:commentId')
  removeComment(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @CurrentUser() user: { userId: string },
  ) {
    return this.emotionsService.removeComment(id, commentId, user.userId);
  }
}
