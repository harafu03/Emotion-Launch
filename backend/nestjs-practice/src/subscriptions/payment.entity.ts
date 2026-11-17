import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
@Entity('payment_history')
@Index('idx_payment_user_id', ['userId', 'id'])
export class PaymentHistory {
  @PrimaryGeneratedColumn({ unsigned: true }) id: number;
  @Column({ name: 'user_id', type: 'varchar', length: 64 }) userId: string;
  @Column({ name: 'plan_code', type: 'varchar', length: 32 }) planCode: string;
  @Column({ type: 'varchar', length: 16 }) status: 'simulated';
  @Column({ type: 'int', default: 0 }) amount: number;
  @Column({ type: 'varchar', length: 16, default: 'development' })
  provider: string;
  @Column({ name: 'period_start', type: 'datetime' }) periodStart: Date;
  @Column({ name: 'period_end', type: 'datetime' }) periodEnd: Date;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
