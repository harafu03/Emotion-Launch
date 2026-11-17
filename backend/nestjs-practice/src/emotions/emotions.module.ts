import { PresenceModule } from '../presence/presence.module.js';
import { EmotionDispatch } from './entities/emotion-dispatch.entity.js';
import { EmotionFireService } from './emotion-fire.service.js';
import { EmotionMailboxService } from './emotion-mailbox.service.js';
import { EmotionDiscussionService } from './emotion-discussion.service.js';
import { ConversationsService } from './conversations.service.js';
import { EmotionApiController } from './emotion-api.controller.js';
import { ConversationsController } from './conversations.controller.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { Subscription } from '../users/entities/subscription.entity.js';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { JwtAuthGuard } from '../users/jwt-auth.guard.js';
import { JwtTokenService } from '../users/jwt-token.service.js';
import { EmotionComment } from './entities/emotion-comment.entity.js';
import { Conversation } from './entities/conversation.entity.js';
import { ConversationMessage } from './entities/conversation-message.entity.js';
import { Emotion } from './entities/emotion.entity.js';
import { EmotionHistoryComment } from './entities/emotion-history-comment.entity.js';
import { EmotionHistory } from './entities/emotion-history.entity.js';
import { EmotionRecipient } from './entities/emotion-recipient.entity.js';
import { EmotionReaction } from './entities/emotion-reaction.entity.js';
import { EmotionSendLog } from './entities/emotion-send-log.entity.js';
import { EmotionsController } from './emotions.controller.js';
import { EmotionsGateway } from './emotions.gateway.js';
import { EmotionsService } from './emotions.service.js';
import { User } from '../users/entities/user.entity.js';

@Module({
  imports: [
    PresenceModule,
    TypeOrmModule.forFeature([
      EmotionDispatch,
      UserBlock,
      Subscription,
      Emotion,
      EmotionRecipient,
      EmotionComment,
      EmotionReaction,
      Conversation,
      ConversationMessage,
      EmotionSendLog,
      EmotionHistory,
      EmotionHistoryComment,
      User,
    ]),
  ],
  controllers: [
    EmotionsController,
    EmotionApiController,
    ConversationsController,
  ],
  providers: [
    EmotionFireService,
    EmotionMailboxService,
    EmotionDiscussionService,
    ConversationsService,
    EmotionsService,
    JwtTokenService,
    JwtAuthGuard,
    EmotionsGateway,
  ],
})
export class EmotionsModule {}
