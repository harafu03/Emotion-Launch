import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Post } from '../../boards/entities/post.entity.js';
import { Emotion } from '../../emotions/entities/emotion.entity.js';
import { EmotionComment } from '../../emotions/entities/emotion-comment.entity.js';
import { EmotionReaction } from '../../emotions/entities/emotion-reaction.entity.js';
import { EmotionRecipient } from '../../emotions/entities/emotion-recipient.entity.js';
import { Subscription } from './subscription.entity.js';

@Entity('users')
export class User {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  userId: string;

  @Column({ type: 'varchar', length: 16, default: 'user', select: false })
  role: 'user' | 'admin';

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ name: 'phone_number', type: 'varchar', length: 20, unique: true })
  phoneNumber: string;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 180,
    select: false,
  })
  passwordHash: string;

  @Column({
    name: 'refresh_token_hash',
    type: 'char',
    length: 64,
    nullable: true,
    select: false,
  })
  refreshTokenHash: string | null;

  @Column({
    name: 'refresh_token_expires_at',
    type: 'datetime',
    nullable: true,
    select: false,
  })
  refreshTokenExpiresAt: Date | null;

  @Column({ name: 'auth_version', type: 'int', unsigned: true, default: 0 })
  authVersion: number;

  @Column({
    name: 'deleted_at',
    type: 'datetime',
    nullable: true,
    select: false,
  })
  deletedAt: Date | null;

  @Column({
    name: 'suspended_at',
    type: 'datetime',
    nullable: true,
    select: false,
  })
  suspendedAt: Date | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  nickname: string | null;

  @Column({
    name: 'profile_image_url',
    type: 'varchar',
    length: 2048,
    nullable: true,
  })
  profileImageUrl: string | null;

  @Column({ name: 'sender_public', type: 'boolean', default: false })
  senderPublic: boolean;

  @Column({ name: 'receive_enabled', type: 'boolean', default: true })
  receiveEnabled: boolean;

  @Column({
    name: 'receive_level',
    type: 'varchar',
    length: 16,
    default: 'normal',
  })
  receiveLevel: 'low' | 'normal' | 'high';

  @Column({ name: 'notifications_enabled', type: 'boolean', default: true })
  notificationsEnabled: boolean;

  @Column({ name: 'notify_emotion_received', type: 'boolean', default: true })
  notifyEmotionReceived: boolean;

  @Column({ name: 'notify_comments', type: 'boolean', default: true })
  notifyComments: boolean;

  @Column({ name: 'notify_conversations', type: 'boolean', default: true })
  notifyConversations: boolean;

  @Column({ name: 'account_public', type: 'boolean', default: false })
  accountPublic: boolean;

  // Self-reported emotional intensity, private to this account.
  @Column({
    name: 'emotion_temperature',
    type: 'tinyint',
    unsigned: true,
    nullable: true,
  })
  emotionTemperature: number | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => Post, (post) => post.author)
  posts: Post[];

  @OneToMany(() => Emotion, (emotion) => emotion.author)
  emotions: Emotion[];

  @OneToMany(() => EmotionRecipient, (recipient) => recipient.recipient)
  receivedEmotions: EmotionRecipient[];

  @OneToMany(() => EmotionComment, (comment) => comment.author)
  emotionComments: EmotionComment[];

  @OneToMany(() => EmotionReaction, (reaction) => reaction.user)
  emotionReactions: EmotionReaction[];

  @OneToMany(() => Subscription, (subscription) => subscription.user)
  subscriptions: Subscription[];
}
