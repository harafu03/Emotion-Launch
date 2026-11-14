import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class FireEmotionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  anonymousName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  title: string;

  @IsString()
  @IsNotEmpty()
  content: string;
}
