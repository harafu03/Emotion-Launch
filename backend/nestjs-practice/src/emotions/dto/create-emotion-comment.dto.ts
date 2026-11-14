import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateEmotionCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  content: string;
}
