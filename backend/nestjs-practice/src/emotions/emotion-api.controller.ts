import { MailboxQueryDto } from './dto/mailbox-query.dto.js';
import { ReactionDto } from './dto/reaction.dto.js';
import {
  Body,
  Controller,
  Delete,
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
import { ArchiveDto, CommentDto, PageDto, TextDto } from '../common/api.dto.js';
import { FireEmotionDto } from './dto/fire-emotion.dto.js';
import { EmotionFireService } from './emotion-fire.service.js';
import { EmotionMailboxService } from './emotion-mailbox.service.js';
import { EmotionDiscussionService } from './emotion-discussion.service.js';
@Controller('emotions')
@UseGuards(JwtAuthGuard, WriteRateGuard)
export class EmotionApiController {
  constructor(
    private readonly fireService: EmotionFireService,
    private readonly mailbox: EmotionMailboxService,
    private readonly discussion: EmotionDiscussionService,
  ) {}
  @Post('fire') fire(
    @CurrentUser() u: { userId: string },
    @Body() dto: FireEmotionDto,
  ) {
    return this.fireService.fire(u.userId, dto);
  }
  @Get('dispatches/:id') result(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.fireService.result(id, u.userId);
  }
  @Get('sent') sent(
    @CurrentUser() u: { userId: string },
    @Query() q: MailboxQueryDto,
  ) {
    return this.mailbox.sent(u.userId, q);
  }
  @Get('received') received(
    @CurrentUser() u: { userId: string },
    @Query() q: MailboxQueryDto,
  ) {
    return this.mailbox.received(u.userId, q);
  }
  @Get(':id') detail(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.mailbox.detail(id, u.userId);
  }
  @Post(':id/read') read(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.mailbox.read(id, u.userId);
  }
  @Patch('sent/:id/archive') archiveSent(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ArchiveDto,
  ) {
    return this.mailbox.setState(id, u.userId, 'sent', dto.archived);
  }
  @Patch('received/:id/archive') archiveReceived(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ArchiveDto,
  ) {
    return this.mailbox.setState(id, u.userId, 'received', dto.archived);
  }
  @Delete('sent/:id') deleteSent(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.mailbox.setState(id, u.userId, 'sent');
  }
  @Delete('received/:id') deleteReceived(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.mailbox.setState(id, u.userId, 'received');
  }
  @Get(':id/discussion') thread(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.discussion.comments(id, u.userId, q);
  }
  @Get(':id/comments') comments(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Query() q: PageDto,
  ) {
    return this.discussion.comments(id, u.userId, q);
  }
  @Post(':id/comments') comment(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: CommentDto,
  ) {
    return this.discussion.add(id, u.userId, dto);
  }
  @Patch(':id/comments/:cid') edit(
    @Param('id', ParseIntPipe) id: number,
    @Param('cid', ParseIntPipe) cid: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: TextDto,
  ) {
    return this.discussion.edit(id, cid, u.userId, dto);
  }
  @Delete(':id/comments/:cid') remove(
    @Param('id', ParseIntPipe) id: number,
    @Param('cid', ParseIntPipe) cid: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.discussion.edit(id, cid, u.userId);
  }
  @Get(':id/reactions') reactions(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.discussion.reactions(id, u.userId);
  }
  @Post(':id/reactions') react(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
    @Body() dto: ReactionDto,
  ) {
    return this.discussion.react(id, u.userId, dto);
  }
  @Delete(':id/reactions') unreact(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() u: { userId: string },
  ) {
    return this.discussion.react(id, u.userId);
  }
}
