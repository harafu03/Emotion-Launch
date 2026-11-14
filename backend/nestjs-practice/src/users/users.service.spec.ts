import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { LoginUserDto } from './dto/login-user.dto.js';
import { RegisterUserDto } from './dto/register-user.dto.js';
import { User } from './entities/user.entity.js';
import { JwtTokenService } from './jwt-token.service.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  let service: UsersService;
  let savedUser: User | undefined;
  const queryBuilder = {
    addSelect: vi.fn(),
    where: vi.fn(),
    getOne: vi.fn(() => Promise.resolve(savedUser ?? null)),
  };
  const userRepository = {
    findOne: vi.fn(),
    create: vi.fn((user: Partial<User>) => user as User),
    save: vi.fn((user: User) => {
      savedUser = { ...user, createdAt: new Date() };
      return Promise.resolve(savedUser);
    }),
    createQueryBuilder: vi.fn(() => queryBuilder),
  };
  const jwtTokenService = {
    sign: vi.fn(() => 'signed-token'),
    expiresIn: 3600,
  };

  beforeEach(async () => {
    savedUser = undefined;
    vi.clearAllMocks();
    queryBuilder.addSelect.mockReturnValue(queryBuilder);
    queryBuilder.where.mockReturnValue(queryBuilder);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: JwtTokenService, useValue: jwtTokenService },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('hashes the password and returns only public registration fields', async () => {
    const user = await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);

    expect(savedUser?.passwordHash).toMatch(/^scrypt\$/);
    expect(user).toMatchObject({
      userId: 'harafu',
      email: 'harafu@example.com',
      phoneNumber: '+821012345678',
    });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('issues a token for the correct password and rejects an incorrect one', async () => {
    await service.register({
      userId: 'harafu',
      password: 'secure-password',
      email: 'harafu@example.com',
      phone_number: '+821012345678',
    } satisfies RegisterUserDto);
    const credentials = {
      userId: 'harafu',
      password: 'secure-password',
    } satisfies LoginUserDto;

    await expect(service.login(credentials)).resolves.toMatchObject({
      accessToken: 'signed-token',
      tokenType: 'Bearer',
      user: { userId: 'harafu' },
    });

    await expect(
      service.login({ ...credentials, password: 'wrong-password' }),
    ).rejects.toThrow('ID 또는 비밀번호가 올바르지 않습니다.');
  });
});
