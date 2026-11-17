import { IsIn } from 'class-validator';

export class ReactionDto {
  @IsIn(['empathy', 'comfort', 'support']) reactionType: string;
}
