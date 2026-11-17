import type { Response } from 'express';
import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { AuthRateLimitGuard } from './auth-rate-limit.guard.js';

describe('UsersController', () => {
  let controller: UsersController;
  const login = vi.fn();

  beforeEach(async () => {
    login.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [
        {
          provide: UsersService,
          useValue: {
            register: vi.fn(),
            login,
            findById: vi.fn(),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .overrideGuard(AuthRateLimitGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<UsersController>(UsersController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
  it('keeps the refresh token out of the login body and sets a protected cookie', async () => {
    login.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh-secret',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: {
        userId: 'harafu',
        email: 'user@example.com',
        phoneNumber: '01012345678',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    });
    const cookie = vi.fn();
    const response = { cookie } as unknown as Response;
    const result = await controller.login(
      { email: 'user@example.com', password: 'secure-password' },
      response,
    );
    expect(result).not.toHaveProperty('refreshToken');
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(cookie).toHaveBeenCalledWith(
      'refresh_token',
      'refresh-secret',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'strict',
        path: '/api/users',
      }),
    );
  });
});
