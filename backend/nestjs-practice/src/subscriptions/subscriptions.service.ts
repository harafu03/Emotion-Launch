import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, LessThanOrEqual } from 'typeorm';
import { Subscription } from '../users/entities/subscription.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PageDto, pageResult } from '../common/api.dto.js';
import { PaymentHistory } from './payment.entity.js';
import { effectivePlan, PLAN_POLICY, Plan } from './plan-policy.js';
@Injectable()
export class SubscriptionsService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  constructor(@InjectDataSource() private readonly db: DataSource) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      void this.expire().catch(() => undefined);
    }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  async expire() {
    await this.db
      .getRepository(Subscription)
      .update(
        { status: 'active', currentPeriodEnd: LessThanOrEqual(new Date()) },
        { status: 'expired' },
      );
  }
  async mine(userId: string) {
    await this.db.getRepository(Subscription).update(
      {
        userId,
        status: 'active',
        currentPeriodEnd: LessThanOrEqual(new Date()),
      },
      { status: 'expired' },
    );
    const row = await this.db.getRepository(Subscription).findOneBy({ userId });
    const plan = effectivePlan(row);
    return {
      plan,
      ...PLAN_POLICY[plan],
      status: row?.status ?? 'free',
      startsAt: row?.currentPeriodStart ?? null,
      endsAt: row?.currentPeriodEnd ?? null,
    };
  }
  async changeDev(userId: string, plan: Plan, days: number) {
    if (
      process.env.NODE_ENV === 'production' ||
      process.env.ENABLE_DEV_SUBSCRIPTIONS !== 'true'
    )
      throw new ForbiddenException('개발용 구독 변경이 비활성화되어 있습니다.');
    if (
      !(plan in PLAN_POLICY) ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 365
    )
      throw new BadRequestException();
    await this.db.transaction(async (manager) => {
      await manager
        .getRepository(User)
        .createQueryBuilder('u')
        .where('u.userId = :userId', { userId })
        .setLock('pessimistic_write')
        .getOneOrFail();
      const startsAt = new Date(Math.floor(Date.now() / 1000) * 1000);
      const endsAt = new Date(startsAt.getTime() + days * 86400000);
      const repo = manager.getRepository(Subscription);
      const existing = await repo.findOneBy({ userId });
      await repo.save(
        repo.create({
          id: existing?.id,
          userId,
          planCode: plan,
          status: plan === 'FREE' ? 'canceled' : 'active',
          currentPeriodStart: startsAt,
          currentPeriodEnd: endsAt,
          provider: 'development',
          canceledAt: plan === 'FREE' ? startsAt : null,
        }),
      );
      await manager.getRepository(PaymentHistory).save({
        userId,
        planCode: plan,
        status: 'simulated',
        amount: 0,
        provider: 'development',
        periodStart: startsAt,
        periodEnd: endsAt,
      });
    });
    return this.mine(userId);
  }
  async payments(userId: string, page: PageDto) {
    const [rows, count] = await this.db
      .getRepository(PaymentHistory)
      .findAndCount({
        where: { userId },
        order: { id: 'DESC' },
        skip: (page.page - 1) * page.limit,
        take: page.limit,
      });
    return pageResult(
      rows.map((r) => ({
        id: r.id,
        plan: r.planCode,
        status: r.status,
        amount: r.amount,
        provider: r.provider,
        startsAt: r.periodStart,
        endsAt: r.periodEnd,
        createdAt: r.createdAt,
      })),
      count,
      page,
    );
  }
}
