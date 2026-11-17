import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Emotion } from './emotion.entity.js';

@Entity('emotion_reactions')
@Unique('uq_emotion_reactions_emotion_user', ['emotionId', 'userId'])
export class EmotionReaction {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'emotion_id', type: 'int', unsigned: true })
  emotionId: number;

  @ManyToOne(() => Emotion, (emotion) => emotion.reactions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'emotion_id' })
  emotion: Relation<Emotion>;

  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId: string;

  @ManyToOne(() => User, (user) => user.emotionReactions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'userId' })
  user: Relation<User>;

  @Column({ name: 'reaction_type', type: 'varchar', length: 32 })
  reactionType: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
