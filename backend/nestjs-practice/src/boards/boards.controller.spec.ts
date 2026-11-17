import { SafetyService } from '../safety/safety.service.js';
import { WriteRateGuard } from '../common/write-rate.guard.js';
import { Test, TestingModule } from '@nestjs/testing';

import { BoardsController } from './boards.controller.js';
import { BoardsService } from './boards.service.js';
import { JwtAuthGuard } from '../users/jwt-auth.guard.js';

describe('BoardsController', () => {
  let controller: BoardsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BoardsController],
      providers: [
        { provide: SafetyService, useValue: {} },
        {
          provide: BoardsService,
          useValue: {
            create: vi.fn(),
            findAll: vi.fn(),
            findOne: vi.fn(),
            update: vi.fn(),
            remove: vi.fn(),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(WriteRateGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<BoardsController>(BoardsController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
