import {
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/)
  userId: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @MaxLength(20)
  @Matches(/^\+?[0-9\s()-]{7,20}$/)
  phone_number: string;
}
