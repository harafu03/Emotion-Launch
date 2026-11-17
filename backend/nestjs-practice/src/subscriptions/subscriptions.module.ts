import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Subscription } from '../users/entities/subscription.entity.js';
import { User } from '../users/entities/user.entity.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { PaymentHistory } from './payment.entity.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { SubscriptionsController } from './subscriptions.controller.js';
@Module({
  imports: [TypeOrmModule.forFeature([Subscription, PaymentHistory, User])],
  providers: [SubscriptionsService, JwtAuthGuard, JwtTokenService],
  controllers: [SubscriptionsController],
})
export class SubscriptionsModule {}
