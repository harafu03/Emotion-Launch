import { AddUserSuspension1810000000000 } from './migrations/1810000000000-AddUserSuspension.js';
import { AddEmotionTemperature1800000000000 } from './migrations/1800000000000-AddEmotionTemperature.js';
import { BoardComment } from '../boards/entities/board-comment.entity.js';
import { EmotionDispatch } from '../emotions/entities/emotion-dispatch.entity.js';
import { PaymentHistory } from '../subscriptions/payment.entity.js';
import { AddCommunityFeatures1790000000000 } from './migrations/1790000000000-AddCommunityFeatures.js';
import { DataSource } from 'typeorm';
import { Board } from '../boards/entities/board.entity.js';
import { Post } from '../boards/entities/post.entity.js';
import { CreateServiceEntities1760000000000 } from './migrations/1760000000000-CreateServiceEntities.js';
import { AddAuthSessionFields1770000000000 } from './migrations/1770000000000-AddAuthSessionFields.js';
import { AddUserSettings1780000000000 } from './migrations/1780000000000-AddUserSettings.js';
import { Conversation } from '../emotions/entities/conversation.entity.js';
import { ConversationMessage } from '../emotions/entities/conversation-message.entity.js';
import { EmotionComment } from '../emotions/entities/emotion-comment.entity.js';
import { EmotionHistoryComment } from '../emotions/entities/emotion-history-comment.entity.js';
import { EmotionHistory } from '../emotions/entities/emotion-history.entity.js';
import { Emotion } from '../emotions/entities/emotion.entity.js';
import { EmotionRecipient } from '../emotions/entities/emotion-recipient.entity.js';
import { EmotionReaction } from '../emotions/entities/emotion-reaction.entity.js';
import { EmotionSendLog } from '../emotions/entities/emotion-send-log.entity.js';
import { Report } from '../users/entities/report.entity.js';
import { Subscription } from '../users/entities/subscription.entity.js';
import { UserBlock } from '../users/entities/user-block.entity.js';
import { User } from '../users/entities/user.entity.js';

const required = (name: string): string => {
  const value = process.env[name];
  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

export default new DataSource({
  type: 'mysql',
  host: required('DB_HOST'),
  port: Number(process.env.DB_PORT ?? 3306),
  username: required('DB_USERNAME'),
  password: required('DB_PASSWORD'),
  database: required('DB_DATABASE'),
  entities: [
    BoardComment,
    EmotionDispatch,
    PaymentHistory,
    User,
    Board,
    Post,
    EmotionHistory,
    EmotionHistoryComment,
    Emotion,
    EmotionRecipient,
    EmotionComment,
    EmotionReaction,
    Conversation,
    ConversationMessage,
    UserBlock,
    Report,
    Subscription,
    EmotionSendLog,
  ],
  migrations: [
    CreateServiceEntities1760000000000,
    AddAuthSessionFields1770000000000,
    AddUserSettings1780000000000,
    AddCommunityFeatures1790000000000,
    AddEmotionTemperature1800000000000,
    AddUserSuspension1810000000000,
  ],
  synchronize: false,
});
