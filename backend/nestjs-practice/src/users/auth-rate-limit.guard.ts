import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

interface RateWindow {
  count: number;
  resetAt: number;
}

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly windows = new Map<string, RateWindow>();
  private readonly windowMs = 60_000;
  private readonly limits: Record<string, number> = {
    register: 5,
    login: 10,
    refresh: 30,
    'email-availability': 20,
    'public-profile': 60,
  };

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const endpoint = request.path.split('/').filter(Boolean).at(-1) ?? '';
    // Login can set an authentication cookie too; reject browser cross-site POSTs.
    const fetchSite = request.headers['sec-fetch-site'];
    if (
      request.method === 'POST' &&
      ['register', 'login', 'refresh'].includes(endpoint) &&
      fetchSite &&
      fetchSite !== 'same-origin'
    )
      throw new ForbiddenException('허용되지 않은 요청 출처입니다.');

    const limit = this.limits[endpoint];
    if (!limit) return true;

    const now = Date.now();
    if (this.windows.size > 10_000) {
      for (const [key, window] of this.windows) {
        if (window.resetAt <= now) this.windows.delete(key);
      }
    }

    const key = `${request.ip ?? 'unknown'}:${endpoint}`;
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }

    if (current.count >= limit) {
      throw new HttpException(
        '요청 횟수가 많습니다. 잠시 후 다시 시도해 주세요.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    current.count += 1;
    return true;
  }
}
