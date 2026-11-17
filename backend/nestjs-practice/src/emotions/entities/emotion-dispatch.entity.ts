import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
@Entity('emotion_dispatches')
@Unique('uq_dispatch_sender_request', ['senderId', 'requestId'])
@Index('idx_dispatch_sender_created', ['senderId', 'createdAt'])
@Index('idx_dispatch_status_created', ['status', 'createdAt'])
export class EmotionDispatch {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;
  @Column({ name: 'sender_id', type: 'varchar', length: 64 }) senderId: string;
  @Column({ name: 'request_id', type: 'varchar', length: 64 })
  requestId: string;
  @Column({ name: 'payload_hash', type: 'char', length: 64 })
  payloadHash: string;
  @Column({ name: 'emotion_id', type: 'int', unsigned: true, nullable: true })
  emotionId: number | null;
  @Column({ name: 'requested_count', type: 'int', unsigned: true })
  requestedCount: number;
  @Column({ type: 'varchar', length: 16, default: 'processing' }) status:
    'processing' | 'completed';
  @Column({ name: 'cooldown_seconds', type: 'int', unsigned: true })
  cooldownSeconds: number;
  @Column({ name: 'next_available_at', type: 'datetime', nullable: true })
  nextAvailableAt: Date | null;
  @Column({
    name: 'failure_reason',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  failureReason: string | null;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
