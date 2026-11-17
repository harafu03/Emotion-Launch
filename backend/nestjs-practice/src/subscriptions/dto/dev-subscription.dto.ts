import { IsIn, IsInt, Max, Min } from 'class-validator';
import type { Plan } from '../plan-policy.js';

export class DevSubscriptionDto {
  @IsIn(['FREE', 'PREMIUM', 'PREMIUM_PLUS']) plan: Plan;
  @IsInt() @Min(1) @Max(365) days = 30;
}
