import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { JwtTokenService } from './jwt-token.service.js';
import { User } from './entities/user.entity.js';
import { UserBlock } from './entities/user-block.entity.js';
import { Report } from './entities/report.entity.js';
import { Subscription } from './entities/subscription.entity.js';
import { AuthRateLimitGuard } from './auth-rate-limit.guard.js';

@Module({
  imports: [TypeOrmModule.forFeature([User, UserBlock, Report, Subscription])],
  controllers: [UsersController],
  providers: [UsersService, JwtTokenService, JwtAuthGuard, AuthRateLimitGuard],
})
export class UsersModule {}
