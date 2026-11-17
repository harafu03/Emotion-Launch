import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Conversation } from './conversation.entity.js';
import { EmotionComment } from './emotion-comment.entity.js';
import { EmotionReaction } from './emotion-reaction.entity.js';
import { EmotionRecipient } from './emotion-recipient.entity.js';

@Entity('emotions')
@Index('idx_emotions_author_created', ['authorId', 'createdAt'])
export class Emotion {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'author_id', type: 'varchar', length: 64 })
  authorId: string;

  @ManyToOne(() => User, (user) => user.emotions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'author_id', referencedColumnName: 'userId' })
  author: Relation<User>;

  @Column({ name: 'anonymous_name', type: 'varchar', length: 64 })
  anonymousName: string;

  @Column({ type: 'varchar', length: 50 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'sender_public_at_send', type: 'boolean', default: false })
  senderPublicAtSend: boolean;

  @Column({ name: 'sender_archived_at', type: 'datetime', nullable: true })
  senderArchivedAt: Date | null;

  @Column({ name: 'sender_deleted_at', type: 'datetime', nullable: true })
  senderDeletedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => EmotionRecipient, (recipient) => recipient.emotion)
  recipients: EmotionRecipient[];

  @OneToMany(() => EmotionComment, (comment) => comment.emotion)
  comments: EmotionComment[];

  @OneToMany(() => EmotionReaction, (reaction) => reaction.emotion)
  reactions: EmotionReaction[];

  @OneToMany(() => Conversation, (conversation) => conversation.emotion)
  conversations: Conversation[];
}
