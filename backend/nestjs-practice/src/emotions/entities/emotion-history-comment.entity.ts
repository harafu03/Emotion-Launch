import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { EmotionHistory } from './emotion-history.entity.js';

// Keeps the existing emotion-history discussion API and rows intact.
@Entity('emotion_history_comments')
export class EmotionHistoryComment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 64 })
  authorId: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'int' })
  historyId: number;

  @ManyToOne(() => EmotionHistory, (history) => history.comments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'historyId' })
  history: Relation<EmotionHistory>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
