import {
  Controller,
  Get,
  Header,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminPageDto, PageDto } from '../common/api.dto.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { AdminGuard } from './admin.guard.js';
import {
  AdminCollection,
  AdminDashboardService,
} from './admin-dashboard.service.js';

@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard, WriteRateGuard)
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get('dashboard/:collection')
  @Header('Cache-Control', 'no-store')
  list(
    @Param('collection', new ParseEnumPipe(AdminCollection))
    collection: AdminCollection,
    @Query() page: AdminPageDto,
  ) {
    return this.dashboard.list(collection, page);
  }

  @Get('conversations/:id/messages')
  @Header('Cache-Control', 'no-store')
  messages(@Param('id', ParseIntPipe) id: number, @Query() page: PageDto) {
    return this.dashboard.messages(id, page);
  }

  @Post('users/:userId/revoke-sessions')
  @Header('Cache-Control', 'no-store')
  revokeSessions(@Param('userId') userId: string) {
    return this.dashboard.revokeSessions(userId);
  }

  @Patch('users/:userId/suspend')
  @Header('Cache-Control', 'no-store')
  suspendUser(@Param('userId') userId: string) {
    return this.dashboard.suspendUser(userId);
  }

  @Patch('users/:userId/reactivate')
  @Header('Cache-Control', 'no-store')
  reactivateUser(@Param('userId') userId: string) {
    return this.dashboard.reactivateUser(userId);
  }
}
