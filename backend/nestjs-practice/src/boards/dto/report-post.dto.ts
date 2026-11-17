import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
export class ReportPostDto {
  @IsString() @IsNotEmpty() @MaxLength(64) reason: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}
