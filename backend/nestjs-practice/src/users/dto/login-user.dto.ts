import { IsString, MaxLength, MinLength } from 'class-validator';

export class LoginUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  userId: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;
}
