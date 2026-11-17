import {
  CanActivate,
  ExecutionContext,
  HttpException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
@Injectable()
export class WriteRateGuard implements CanActivate {
  private readonly windows = new Map<
    string,
    { count: number; until: number }
  >();
  canActivate(context: ExecutionContext) {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: { userId: string } }>();
    if (req.method === 'GET') return true;
    const now = Date.now();
    for (const [key, value] of this.windows)
      if (value.until <= now) this.windows.delete(key);
    const key = `${req.user?.userId ?? req.ip}`;
    const window = this.windows.get(key) ?? { count: 0, until: now + 60000 };
    if (++window.count > 60)
      throw new HttpException('요청이 너무 많습니다.', 429);
    this.windows.set(key, window);
    return true;
  }
}
