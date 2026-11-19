import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
  Injectable,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity.js';
import type { AuthenticatedRequest } from '../users/jwt-auth.guard.js';
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.user) throw new UnauthorizedException();
    const admin = await this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .select('u.userId')
      .where('u.userId = :id', { id: request.user.userId })
      .andWhere('u.role = :role', { role: 'admin' })
      .andWhere('u.deletedAt IS NULL AND u.suspendedAt IS NULL')
      .andWhere('u.authVersion = :version', {
        version: request.user.authVersion,
      })
      .getOne();
    if (!admin) throw new ForbiddenException('관리자 권한이 필요합니다.');
    return true;
  }
}
