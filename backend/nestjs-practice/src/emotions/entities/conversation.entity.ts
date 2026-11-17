import type { Relation } from 'typeorm';
import {
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  Column,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { ConversationMessage } from './conversation-message.entity.js';
import { Emotion } from './emotion.entity.js';

@Entity('conversations')
@Unique('uq_conversations_emotion_participants', [
  'emotionId',
  'emotionAuthorId',
  'commentAuthorId',
])
@Index('idx_conversations_comment_author_updated', [
  'commentAuthorId',
  'updatedAt',
])
export class Conversation {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'emotion_id', type: 'int', unsigned: true })
  emotionId: number;

  @ManyToOne(() => Emotion, (emotion) => emotion.conversations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'emotion_id' })
  emotion: Relation<Emotion>;

  @Column({ name: 'emotion_author_id', type: 'varchar', length: 64 })
  emotionAuthorId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'emotion_author_id', referencedColumnName: 'userId' })
  emotionAuthor: Relation<User>;

  @Column({ name: 'comment_author_id', type: 'varchar', length: 64 })
  commentAuthorId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'comment_author_id', referencedColumnName: 'userId' })
  commentAuthor: Relation<User>;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: 'pending' | 'accepted' | 'rejected' | 'canceled' | 'closed';

  @Column({ name: 'responded_at', type: 'datetime', nullable: true })
  respondedAt: Date | null;

  @Column({ name: 'retry_after', type: 'datetime', nullable: true })
  retryAfter: Date | null;

  @Column({
    name: 'source_comment_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  sourceCommentId: number | null;

  @Column({ name: 'last_message_at', type: 'datetime', nullable: true })
  lastMessageAt: Date | null;

  @Column({ name: 'closed_at', type: 'datetime', nullable: true })
  closedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => ConversationMessage, (message) => message.conversation)
  messages: ConversationMessage[];
}
