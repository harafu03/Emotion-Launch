import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';

import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { BoardsService } from './boards.service.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';

@Controller('boards')
export class BoardsController {
  constructor(
    private readonly boardsService: BoardsService,
  ) {}

  // 게시글 생성
  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Body() dto: CreateBoardDto,
    @CurrentUser() user: { userId: string },
  ) {
    return this.boardsService.create(dto, user.userId);
  }

  // 전체 게시글 조회
  @Get()
  findAll() {
    return this.boardsService.findAll();
  }

  // 특정 게시글 조회
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.boardsService.findOne(id);
  }

  // 게시글 수정
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBoardDto,
    @CurrentUser() user: { userId: string },
  ) {
    return this.boardsService.update(id, dto, user.userId);
  }

  // 게시글 삭제
  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: { userId: string },
  ) {
    return this.boardsService.remove(id, user.userId);
  }
}