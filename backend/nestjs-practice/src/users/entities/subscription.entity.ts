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
import { User } from './user.entity.js';

@Entity('subscriptions')
@Unique('uq_subscriptions_user', ['userId'])
@Unique('uq_subscriptions_provider_id', ['providerSubscriptionId'])
export class Subscription {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'user_id', type: 'varchar', length: 64 })
  userId: string;

  @ManyToOne(() => User, (user) => user.subscriptions, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id', referencedColumnName: 'userId' })
  user: Relation<User>;

  @Column({ name: 'plan_code', type: 'varchar', length: 32 })
  planCode: string;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: 'pending' | 'active' | 'canceled' | 'expired' | 'failed';

  @Column({ type: 'varchar', length: 32, nullable: true })
  provider: string | null;

  @Column({
    name: 'provider_subscription_id',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  providerSubscriptionId: string | null;

  @Column({ name: 'current_period_start', type: 'datetime', nullable: true })
  currentPeriodStart: Date | null;

  @Column({ name: 'current_period_end', type: 'datetime', nullable: true })
  currentPeriodEnd: Date | null;

  @Column({ name: 'canceled_at', type: 'datetime', nullable: true })
  canceledAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
