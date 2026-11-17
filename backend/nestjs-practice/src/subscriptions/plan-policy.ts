import type { Subscription } from '../users/entities/subscription.entity.js';
export const PLAN_POLICY = {
  FREE: { maxRecipients: 10, cooldownSeconds: 900 },
  PREMIUM: { maxRecipients: 25, cooldownSeconds: 300 },
  PREMIUM_PLUS: { maxRecipients: 50, cooldownSeconds: 120 },
} as const;
export type Plan = keyof typeof PLAN_POLICY;
export function effectivePlan(
  subscription: Subscription | null,
  now = new Date(),
): Plan {
  if (
    !subscription ||
    subscription.status !== 'active' ||
    !subscription.currentPeriodStart ||
    !subscription.currentPeriodEnd ||
    subscription.currentPeriodStart > now ||
    subscription.currentPeriodEnd <= now
  )
    return 'FREE';
  return subscription.planCode === 'PREMIUM' ||
    subscription.planCode === 'PREMIUM_PLUS'
    ? subscription.planCode
    : 'FREE';
}
