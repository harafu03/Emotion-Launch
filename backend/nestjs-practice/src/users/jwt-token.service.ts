import { createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtTokenService {
  private readonly secret: string;
  readonly expiresIn = 60 * 60;

  constructor(config: ConfigService) {
    this.secret = config.getOrThrow<string>('JWT_SECRET');

    if (Buffer.byteLength(this.secret) < 32) {
      throw new Error('JWT_SECRET must be at least 32 bytes long.');
    }
  }

  sign(userId: string): string {
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({ sub: userId, iat: now, exp: now + this.expiresIn });
    const input = `${header}.${payload}`;

    return `${input}.${this.signature(input)}`;
  }

  verify(token: string): { userId: string } {
    const parts = token.split('.');
    if (
      parts.length !== 3 ||
      parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
    ) {
      throw new UnauthorizedException('유효하지 않은 토큰입니다.');
    }

    const [headerPart, payloadPart, signaturePart] = parts;
    const input = `${headerPart}.${payloadPart}`;
    const expected = Buffer.from(this.signature(input), 'base64url');
    const actual = Buffer.from(signaturePart, 'base64url');

    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new UnauthorizedException('유효하지 않은 토큰입니다.');
    }

    const header = decode(headerPart);
    const payload = decode(payloadPart);

    if (
      !isRecord(header) ||
      header.alg !== 'HS256' ||
      !isRecord(payload) ||
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      throw new UnauthorizedException('유효하지 않거나 만료된 토큰입니다.');
    }

    return { userId: payload.sub };
  }

  private signature(input: string): string {
    return createHmac('sha256', this.secret).update(input).digest('base64url');
  }
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode(value: string): unknown {
  try {
    return JSON.parse(Buffer.from(value, 'base64url').toString('utf8')) as unknown;
  } catch {
    throw new UnauthorizedException('유효하지 않은 토큰입니다.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
