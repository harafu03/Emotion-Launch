import type { Relation } from 'typeorm';
import {
  Check,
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
import { User } from './user.entity.js';

@Entity('user_blocks')
@Unique('uq_user_blocks_pair', ['blockerId', 'blockedUserId'])
@Check('chk_user_blocks_not_self', '`blocker_id` <> `blocked_user_id`')
@Index('idx_user_blocks_blocked', ['blockedUserId'])
export class UserBlock {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_id', referencedColumnName: 'userId' })
  blocker: Relation<User>;

  @Column({ name: 'blocker_id', type: 'varchar', length: 64 })
  blockerId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_user_id', referencedColumnName: 'userId' })
  blockedUser: Relation<User>;

  @Column({ name: 'blocked_user_id', type: 'varchar', length: 64 })
  blockedUserId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
