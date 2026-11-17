import {
  IsEmail,
  ValidateIf,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class UpdateProfileDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(20)
  @Matches(/^\+?[0-9\s()-]{7,20}$/)
  phone_number?: string;
}
