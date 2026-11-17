import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { BoardsController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';
import { BoardComment } from './entities/board-comment.entity.js';
import { Board } from './entities/board.entity.js';
import { Post } from './entities/post.entity.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { User } from '../users/entities/user.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Board, BoardComment, Post, User])],
  controllers: [BoardsController],
  providers: [BoardsService, JwtTokenService, JwtAuthGuard],
})
export class BoardsModule {}
