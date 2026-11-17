import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';

import { JwtTokenService } from './jwt-token.service.js';

describe('JwtTokenService', () => {
  let service: JwtTokenService;
  const secret = 'a-test-secret-that-is-at-least-thirty-two-bytes';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtTokenService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) =>
              key === 'JWT_REFRESH_SECRET' ? `${secret}-refresh` : secret,
            get: () => undefined,
          },
        },
      ],
    }).compile();

    service = module.get<JwtTokenService>(JwtTokenService);
  });

  it('signs and verifies a user ID', () => {
    const token = service.sign('harafu');

    expect(service.verify(token)).toEqual({ userId: 'harafu', authVersion: 0 });
  });

  it('signs refresh tokens with a different secret and token type', () => {
    const refresh = service.signRefresh('harafu', 3);

    expect(service.verifyRefresh(refresh.token)).toEqual({
      userId: 'harafu',
      authVersion: 3,
    });
    expect(() => service.verify(refresh.token)).toThrow(
      '유효하지 않은 토큰입니다.',
    );
  });

  it('rejects a token whose signature has been changed', () => {
    const token = service.sign('harafu');
    const [header, payload, signature] = token.split('.');
    const replacement = signature.startsWith('a') ? 'b' : 'a';
    const changedToken = `${header}.${payload}.${replacement}${signature.slice(1)}`;

    expect(() => service.verify(changedToken)).toThrow(
      '유효하지 않은 토큰입니다.',
    );
  });
  it.each(['JWT_SECRET', 'JWT_REFRESH_SECRET'])(
    'rejects example %s in production',
    (key) => {
      const config = {
        get: (name: string) => (name === 'NODE_ENV' ? 'production' : undefined),
        getOrThrow: (name: string) =>
          name === key
            ? 'replace-with-a-random-secret-at-least-32-characters'
            : `${secret}-${name}`,
      } as unknown as ConfigService;
      expect(() => new JwtTokenService(config)).toThrow(
        `${key} must be replaced`,
      );
    },
  );
  it('accepts distinct non-placeholder production secrets', () => {
    const config = {
      get: (name: string) => (name === 'NODE_ENV' ? 'production' : undefined),
      getOrThrow: (name: string) => `${secret}-${name}`,
    } as unknown as ConfigService;
    expect(
      new JwtTokenService(config).verify(
        new JwtTokenService(config).sign('production-user'),
      ).userId,
    ).toBe('production-user');
  });
});
