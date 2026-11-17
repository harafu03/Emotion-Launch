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

@Entity('posts')
@Index('idx_posts_author_created', ['authorId', 'createdAt'])
export class Post {
  @PrimaryGeneratedColumn({ type: 'int', unsigned: true })
  id: number;

  @Column({ name: 'author_id', type: 'varchar', length: 64 })
  authorId: string;

  @ManyToOne(() => User, (user) => user.posts, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'author_id', referencedColumnName: 'userId' })
  author: Relation<User>;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
