import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PageDto } from '../../common/api.dto.js';
export class ListBoardsDto extends PageDto {
  @IsOptional() @IsIn(['anonymous', 'general']) type?: 'anonymous' | 'general';
  @IsOptional() @IsString() @MaxLength(100) search?: string;
}
