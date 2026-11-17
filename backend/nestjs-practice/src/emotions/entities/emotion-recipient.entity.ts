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
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { Emotion } from './emotion.entity.js';
import { EmotionSendLog } from './emotion-send-log.entity.js';

@Entity('emotion_recipients')
@Unique('uq_emotion_recipients_emotion_user', ['emotionId', 'recipientId'])
@Index('idx_emotion_recipients_user_created', ['recipientId', 'createdAt'])
export class EmotionRecipient {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'emotion_id', type: 'int', unsigned: true })
  emotionId: number;

  @ManyToOne(() => Emotion, (emotion) => emotion.recipients, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'emotion_id' })
  emotion: Relation<Emotion>;

  @Column({ name: 'recipient_id', type: 'varchar', length: 64 })
  recipientId: string;

  @ManyToOne(() => User, (user) => user.receivedEmotions, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'recipient_id', referencedColumnName: 'userId' })
  recipient: Relation<User>;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: 'pending' | 'sent' | 'failed' | 'read';

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'delivered_at', type: 'datetime', nullable: true })
  deliveredAt: Date | null;

  @Column({ name: 'history_id', type: 'int', nullable: true })
  historyId: number | null;

  @Column({ name: 'read_at', type: 'datetime', nullable: true })
  readAt: Date | null;

  @Column({ name: 'archived_at', type: 'datetime', nullable: true })
  archivedAt: Date | null;

  @Column({ name: 'deleted_at', type: 'datetime', nullable: true })
  deletedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => EmotionSendLog, (log) => log.recipientRecord)
  sendLogs: EmotionSendLog[];
}
