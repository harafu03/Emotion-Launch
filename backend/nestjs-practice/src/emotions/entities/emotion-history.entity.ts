import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { EmotionHistoryComment } from './emotion-history-comment.entity.js';

@Entity('emotion_histories')
@Index('idx_emotion_histories_receiver_created', ['receiverId', 'createdAt'])
export class EmotionHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 64 })
  senderId: string;

  @Column({ type: 'varchar', length: 64 })
  receiverId: string;

  @Column({ type: 'varchar', length: 64 })
  anonymousName: string;

  @Column({ name: 'sender_public_at_send', type: 'boolean', default: false })
  senderPublicAtSend: boolean;

  @Column({ type: 'varchar', length: 50 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'hidden_at', type: 'datetime', nullable: true })
  hiddenAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => EmotionHistoryComment, (comment) => comment.history)
  comments: EmotionHistoryComment[];
}
