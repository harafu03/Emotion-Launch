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
import { Board } from './board.entity.js';
@Entity('board_comments')
@Index('idx_board_comments_board_id', ['boardId', 'id'])
export class BoardComment {
  @PrimaryGeneratedColumn() id: number;
  @Column({ name: 'board_id', type: 'int' }) boardId: number;
  @ManyToOne(() => Board, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'board_id' })
  board: Relation<Board>;
  @Column({ name: 'author_id', type: 'varchar', length: 64 }) authorId: string;
  @Column({ type: 'text' }) content: string;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
