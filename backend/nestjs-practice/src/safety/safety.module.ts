import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../users/entities/user.entity.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { Report } from '../users/entities/report.entity.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { SafetyService } from './safety.service.js';
import { AdminDashboardController } from './admin-dashboard.controller.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { AdminGuard } from './admin.guard.js';
import {
  SafetyController,
  AdminReportsController,
} from './safety.controller.js';
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User, UserBlock, Report])],
  providers: [
    SafetyService,
    AdminDashboardService,
    AdminGuard,
    JwtAuthGuard,
    JwtTokenService,
    WriteRateGuard,
  ],
  controllers: [
    SafetyController,
    AdminReportsController,
    AdminDashboardController,
  ],
  exports: [SafetyService, WriteRateGuard],
})
export class SafetyModule {}
