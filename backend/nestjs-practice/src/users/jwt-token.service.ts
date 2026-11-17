import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtTokenService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  readonly expiresIn: number;
  readonly refreshExpiresIn: number;

  constructor(config: ConfigService) {
    this.accessSecret = config.getOrThrow<string>('JWT_SECRET');
    this.refreshSecret = config.getOrThrow<string>('JWT_REFRESH_SECRET');
    if (config.get<string>('NODE_ENV') === 'production') {
      for (const [name, secret] of [
        ['JWT_SECRET', this.accessSecret],
        ['JWT_REFRESH_SECRET', this.refreshSecret],
      ]) {
        if (/^(replace|use-a-different|change[-_ ]?me|your[-_ ])/i.test(secret))
          throw new Error(
            `${name} must be replaced with a randomly generated production secret.`,
          );
      }
    }

    if (Buffer.byteLength(this.accessSecret) < 32) {
      throw new Error('JWT_SECRET must be at least 32 bytes long.');
    }
    if (Buffer.byteLength(this.refreshSecret) < 32) {
      throw new Error('JWT_REFRESH_SECRET must be at least 32 bytes long.');
    }
    if (this.accessSecret === this.refreshSecret) {
      throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different.');
    }

    this.expiresIn = readPositiveInteger(
      config,
      'JWT_ACCESS_TTL_SECONDS',
      15 * 60,
    );
    this.refreshExpiresIn = readPositiveInteger(
      config,
      'JWT_REFRESH_TTL_SECONDS',
      7 * 24 * 60 * 60,
    );
  }

  sign(userId: string, authVersion = 0): string {
    return this.signWithSecret(
      this.accessSecret,
      { sub: userId, av: authVersion, typ: 'access' },
      this.expiresIn,
    );
  }

  signRefresh(
    userId: string,
    authVersion: number,
  ): {
    token: string;
    expiresAt: Date;
  } {
    const token = this.signWithSecret(
      this.refreshSecret,
      {
        sub: userId,
        av: authVersion,
        typ: 'refresh',
        jti: randomBytes(32).toString('base64url'),
      },
      this.refreshExpiresIn,
    );

    return {
      token,
      expiresAt: new Date(Date.now() + this.refreshExpiresIn * 1000),
    };
  }

  verify(token: string): { userId: string; authVersion: number } {
    const claims = this.verifyWithSecret(token, this.accessSecret, 'access');
    return { userId: claims.sub, authVersion: claims.av };
  }

  verifyRefresh(token: string): { userId: string; authVersion: number } {
    const claims = this.verifyWithSecret(token, this.refreshSecret, 'refresh');
    if (typeof claims.jti !== 'string' || claims.jti.length === 0) {
      throw new UnauthorizedException('유효하지 않은 Refresh Token입니다.');
    }
    return { userId: claims.sub, authVersion: claims.av };
  }

  private signWithSecret(
    secret: string,
    claims: Record<string, string | number>,
    expiresIn: number,
  ): string {
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({ ...claims, iat: now, exp: now + expiresIn });
    const input = `${header}.${payload}`;

    return `${input}.${this.signature(input, secret)}`;
  }

  private verifyWithSecret(
    token: string,
    secret: string,
    expectedType: 'access' | 'refresh',
  ): { sub: string; av: number; jti?: string } {
    const parts = token.split('.');
    if (
      parts.length !== 3 ||
      parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))
    ) {
      throw new UnauthorizedException('유효하지 않은 토큰입니다.');
    }

    const [headerPart, payloadPart, signaturePart] = parts;
    const input = `${headerPart}.${payloadPart}`;
    const expected = Buffer.from(this.signature(input, secret), 'base64url');
    const actual = Buffer.from(signaturePart, 'base64url');

    if (
      actual.length !== expected.length ||
      !timingSafeEqual(actual, expected)
    ) {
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
      payload.typ !== expectedType ||
      !Number.isInteger(payload.av) ||
      (payload.av as number) < 0 ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      throw new UnauthorizedException('유효하지 않거나 만료된 토큰입니다.');
    }

    return {
      sub: payload.sub,
      av: payload.av as number,
      ...(typeof payload.jti === 'string' ? { jti: payload.jti } : {}),
    };
  }

  private signature(input: string, secret: string): string {
    return createHmac('sha256', secret).update(input).digest('base64url');
  }
}

function readPositiveInteger(
  config: ConfigService,
  key: string,
  fallback: number,
): number {
  const value = config.get<string>(key);
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${key} must be a positive integer.`);
  }
  return parsed;
}

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function decode(value: string): unknown {
  try {
    return JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as unknown;
  } catch {
    throw new UnauthorizedException('유효하지 않은 토큰입니다.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
