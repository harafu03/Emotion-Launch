import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { BoardsController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';
import { Board } from './entities/board.entity.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Board])],
  controllers: [BoardsController],
  providers: [BoardsService, JwtTokenService, JwtAuthGuard],
})
export class BoardsModule {}