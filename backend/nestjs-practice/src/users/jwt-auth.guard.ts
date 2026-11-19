import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import { Repository } from 'typeorm';

import { User } from './entities/user.entity.js';
import { JwtTokenService } from './jwt-token.service.js';

export interface AuthenticatedRequest extends Request {
  user: { userId: string; authVersion: number };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtTokenService: JwtTokenService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match = authorization?.match(/^Bearer\s+(\S+)$/i);

    if (!match) {
      throw new UnauthorizedException('Bearer 토큰이 필요합니다.');
    }

    const claims = this.jwtTokenService.verify(match[1]);
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect(['user.deletedAt', 'user.suspendedAt'])
      .where('user.userId = :userId', { userId: claims.userId })
      .getOne();

    if (
      !user ||
      user.deletedAt ||
      user.suspendedAt ||
      user.authVersion !== claims.authVersion
    ) {
      throw new UnauthorizedException(
        '인증 정보가 만료되었거나 취소되었습니다.',
      );
    }

    request.user = claims;
    return true;
  }
}
