import type { ExecutionContext } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { User } from './entities/user.entity.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import type { JwtTokenService } from './jwt-token.service.js';

describe('JwtAuthGuard', () => {
  const claims = { userId: 'harafu', authVersion: 2 };
  const verify = vi.fn(() => claims);
  const getOne = vi.fn();
  const builder = { addSelect: vi.fn(), where: vi.fn(), getOne };
  const repository = { createQueryBuilder: () => builder };
  const guard = new JwtAuthGuard(
    { verify } as unknown as JwtTokenService,
    repository as unknown as Repository<User>,
  );

  beforeEach(() => {
    vi.clearAllMocks();
    builder.addSelect.mockReturnValue(builder);
    builder.where.mockReturnValue(builder);
  });

  function context(request: object): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => request }),
    } as ExecutionContext;
  }

  it('makes verified user claims available on the request', async () => {
    getOne.mockResolvedValue({ authVersion: 2, deletedAt: null });
    const request = { headers: { authorization: 'Bearer access-token' } };
    await expect(guard.canActivate(context(request))).resolves.toBe(true);
    expect(request).toHaveProperty('user', claims);
  });

  it.each([
    null,
    { authVersion: 3, deletedAt: null },
    { authVersion: 2, deletedAt: new Date() },
  ])('rejects missing, revoked, or deleted accounts: %j', async (user) => {
    getOne.mockResolvedValue(user);
    await expect(
      guard.canActivate(
        context({ headers: { authorization: 'Bearer access-token' } }),
      ),
    ).rejects.toThrow('인증 정보');
  });

  it('rejects requests without a bearer token', async () => {
    await expect(guard.canActivate(context({ headers: {} }))).rejects.toThrow(
      'Bearer',
    );
    expect(getOne).not.toHaveBeenCalled();
  });
});
