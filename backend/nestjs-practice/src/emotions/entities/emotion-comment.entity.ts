import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import { User } from '../../users/entities/user.entity.js';
import { Emotion } from './emotion.entity.js';

@Entity('emotion_comments')
@Index('idx_emotion_comments_emotion_created', ['emotionId', 'createdAt'])
export class EmotionComment {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'author_id', type: 'varchar', length: 64 })
  authorId: string;

  @ManyToOne(() => User, (user) => user.emotionComments, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'author_id', referencedColumnName: 'userId' })
  author: Relation<User>;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'emotion_id', type: 'int', unsigned: true })
  emotionId: number;

  @ManyToOne(() => Emotion, (emotion) => emotion.comments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'emotion_id' })
  emotion: Relation<Emotion>;

  @Column({ name: 'parent_id', type: 'int', unsigned: true, nullable: true })
  parentId: number | null;

  @Column({ name: 'deleted_at', type: 'datetime', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
