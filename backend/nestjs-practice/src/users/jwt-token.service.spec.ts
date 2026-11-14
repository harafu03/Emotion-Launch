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
          useValue: { getOrThrow: () => secret },
        },
      ],
    }).compile();

    service = module.get<JwtTokenService>(JwtTokenService);
  });

  it('signs and verifies a user ID', () => {
    const token = service.sign('harafu');

    expect(service.verify(token)).toEqual({ userId: 'harafu' });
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
});
