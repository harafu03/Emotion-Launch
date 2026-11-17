import {
  ConversationActionDto,
  ConversationMessageDto,
  ConversationRequestDto,
} from './dto/conversation.dto.js';
import {
  Body,
  Controller,
  Get,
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
import { PageDto } from '../common/api.dto.js';
import { ConversationsService } from './conversations.service.js';
@Controller('conversations')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class ConversationsController {
  constructor(private readonly service: ConversationsService) {}
  @Post('emotion/:id') request(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ConversationRequestDto,
  ) {
    return this.service.request(id, u.userId, dto.commentId);
  }
  @Get() list(@CurrentUser() u: { userId: string }, @Query() q: PageDto) {
    return this.service.list(u.userId, q);
  }
  @Get(':id') detail(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.detail(id, u.userId);
  }
  @Patch(':id') action(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ConversationActionDto,
  ) {
    return this.service.action(id, u.userId, dto.action);
  }
  @Get(':id/messages') messages(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.service.messages(id, u.userId, q);
  }
  @Post(':id/messages') send(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ConversationMessageDto,
  ) {
    return this.service.send(id, u.userId, dto);
  }
  @Post(':id/read') read(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.service.read(id, u.userId);
  }
}
