import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { EmotionComment } from './emotion-comment.entity.js';

@Entity('emotion_histories')
export class EmotionHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 64 })
  senderId: string;

  @Column({ type: 'varchar', length: 64 })
  receiverId: string;

  @Column({ type: 'varchar', length: 20 })
  anonymousName: string;

  @Column({ type: 'varchar', length: 50 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => EmotionComment, (comment) => comment.history)
  comments: EmotionComment[];
}
