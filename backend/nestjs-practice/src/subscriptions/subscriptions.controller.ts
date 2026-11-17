import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { PageDto } from '../common/api.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { DevSubscriptionDto } from './dto/dev-subscription.dto.js';
@Controller('subscriptions')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}
  @Get('me') mine(@CurrentUser() u: { userId: string }) {
    return this.service.mine(u.userId);
  }
  @Get('payments') payments(
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.service.payments(u.userId, q);
  }
  @Post('dev/change') change(
    @CurrentUser() u: { userId: string },
    @Body() dto: DevSubscriptionDto,
  ) {
    return this.service.changeDev(u.userId, dto.plan, dto.days);
  }
}
