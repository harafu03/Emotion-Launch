import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Board } from './entities/board.entity.js';
import { CreateBoardDto } from './dto/create-board.dto.js';
import { UpdateBoardDto } from './dto/update-board.dto.js';

@Injectable()
export class BoardsService {
  constructor(
    @InjectRepository(Board)
    private readonly boardRepository: Repository<Board>,
  ) {}

  // 게시글 생성
  async create(dto: CreateBoardDto): Promise<Board> {
    const board = this.boardRepository.create(dto);

    return await this.boardRepository.save(board);
  }

  // 전체 게시글 조회
  async findAll(): Promise<Board[]> {
    return await this.boardRepository.find({
      order: {
        createdAt: 'DESC',
      },
    });
  }

  // 특정 게시글 조회
  async findOne(id: number): Promise<Board> {
    const board = await this.boardRepository.findOne({
      where: { id },
    });

    if (!board) {
      throw new NotFoundException('게시글을 찾을 수 없습니다.');
    }

    return board;
  }

  // 게시글 수정
  async update(
    id: number,
    dto: UpdateBoardDto,
  ): Promise<Board> {
    const board = await this.findOne(id);

    Object.assign(board, dto);

    return await this.boardRepository.save(board);
  }

  // 게시글 삭제
  async remove(id: number): Promise<void> {
    const board = await this.findOne(id);

    await this.boardRepository.remove(board);
  }
}