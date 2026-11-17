import type { Relation } from 'typeorm';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { EmotionRecipient } from './emotion-recipient.entity.js';

@Entity('emotion_send_logs')
@Unique('uq_emotion_send_logs_recipient', ['emotionRecipientId'])
@Unique('uq_emotion_send_logs_dedupe_key', ['dedupeKey'])
@Index('idx_emotion_send_logs_status_created', ['status', 'createdAt'])
export class EmotionSendLog {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'emotion_recipient_id', type: 'int', unsigned: true })
  emotionRecipientId: number;

  @ManyToOne(() => EmotionRecipient, (recipient) => recipient.sendLogs, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'emotion_recipient_id' })
  recipientRecord: Relation<EmotionRecipient>;

  @Column({ name: 'dedupe_key', type: 'varchar', length: 128 })
  dedupeKey: string;

  @Column({ type: 'varchar', length: 16, default: 'queued' })
  status: 'queued' | 'sent' | 'failed';

  @Column({ name: 'attempt_count', type: 'int', unsigned: true, default: 0 })
  attemptCount: number;

  @Column({
    name: 'error_message',
    type: 'varchar',
    length: 1000,
    nullable: true,
  })
  errorMessage: string | null;

  @Column({ name: 'sent_at', type: 'datetime', nullable: true })
  sentAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
