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

@Entity('emotion_comments')
export class EmotionComment {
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
  history: EmotionHistory;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
