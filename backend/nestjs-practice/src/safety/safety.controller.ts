import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../users/current-user.decorator.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { PageDto, ReportDto, ReviewReportDto } from '../common/api.dto.js';
import { SafetyService } from './safety.service.js';
import { AdminGuard } from './admin.guard.js';
@Controller('safety')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class SafetyController {
  constructor(private readonly service: SafetyService) {}
  @Get('blocks') blocks(
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.service.blocks(u.userId, q);
  }
  @Post('blocks/:userId') block(
    @CurrentUser() u: { userId: string },
    @Param('userId') id: string,
  ) {
    return this.service.block(u.userId, id);
  }
  @Delete('blocks/:userId') unblock(
    @CurrentUser() u: { userId: string },
    @Param('userId') id: string,
  ) {
    return this.service.unblock(u.userId, id);
  }
  @Post('reports') report(
    @CurrentUser() u: { userId: string },
    @Body() dto: ReportDto,
  ) {
    return this.service.report(u.userId, dto);
  }
  @Get('reports') reports(
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.service.myReports(u.userId, q);
  }
}
@Controller('admin/reports')
@UseGuards(JwtAuthGuard, AdminGuard, WriteRateGuard)
export class AdminReportsController {
  constructor(private readonly service: SafetyService) {}
  @Header('Cache-Control', 'no-store')
  @Get()
  list(@Query() q: PageDto) {
    return this.service.adminReports(q);
  }
  @Header('Cache-Control', 'no-store')
  @Get(':id/target')
  target(@Param('id', ParseIntPipe) id: number) {
    return this.service.adminReportTarget(id);
  }
  @Header('Cache-Control', 'no-store')
  @Patch(':id')
  review(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ReviewReportDto,
  ) {
    return this.service.review(id, u.userId, dto);
  }
}
