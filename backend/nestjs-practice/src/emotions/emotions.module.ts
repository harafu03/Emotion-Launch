import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { EmotionComment } from './entities/emotion-comment.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';
import { EmotionsController } from './emotions.controller.js';
import { EmotionsGateway } from './emotions.gateway.js';
import { EmotionsService } from './emotions.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([EmotionHistory, EmotionComment])],
  controllers: [EmotionsController],
  providers: [EmotionsService, JwtTokenService, JwtAuthGuard, EmotionsGateway],
})
export class EmotionsModule {}
