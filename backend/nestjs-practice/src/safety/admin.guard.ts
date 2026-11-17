import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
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
    const admin = await this.db
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.role')
      .where('u.userId = :id', { id: request.user.userId })
      .andWhere('u.role = :role', { role: 'admin' })
      .getOne();
    if (!admin) throw new ForbiddenException('관리자 권한이 필요합니다.');
    return true;
  }
}
