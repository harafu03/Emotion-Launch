import { effectivePlan, PLAN_POLICY } from './plan-policy.js';
import type { Subscription } from '../users/entities/subscription.entity.js';
describe('server subscription policy', () => {
  const now = new Date('2026-11-15T12:00:00Z');
  const active = {
    planCode: 'PREMIUM_PLUS',
    status: 'active',
    currentPeriodStart: new Date(now.getTime() - 1000),
    currentPeriodEnd: new Date(now.getTime() + 1000),
  };
  it.each([
    ['FREE', 10, 900],
    ['PREMIUM', 25, 300],
    ['PREMIUM_PLUS', 50, 120],
  ] as const)(
    'uses the correct limits for %s',
    (plan, maxRecipients, cooldownSeconds) => {
      expect(PLAN_POLICY[plan]).toEqual({ maxRecipients, cooldownSeconds });
    },
  );
  it('grants a paid plan only during the active paid period', () => {
    expect(effectivePlan(active as Subscription, now)).toBe('PREMIUM_PLUS');
    for (const change of [
      { status: 'expired' },
      { status: 'pending' },
      { status: 'canceled' },
      { status: 'failed' },
      { currentPeriodStart: new Date(now.getTime() + 1) },
      { currentPeriodEnd: now },
      { currentPeriodEnd: null },
      { planCode: 'admin' },
    ]) {
      expect(effectivePlan({ ...active, ...change } as Subscription, now)).toBe(
        'FREE',
      );
    }
    expect(effectivePlan(null, now)).toBe('FREE');
  });
});
