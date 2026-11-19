import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class PageDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
}
export class AdminPageDto extends PageDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(64)
  search?: string;
}
export class TextDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  content: string;
}
export class CommentDto extends TextDto {
  @ValidateIf((_o, v: unknown) => v !== undefined)
  @IsInt()
  @Min(1)
  parentId?: number;
}
export class ArchiveDto {
  @IsBoolean() archived: boolean;
}
export class ReportDto {
  @IsString()
  @IsIn(['user', 'post', 'emotion', 'comment', 'board_comment', 'conversation'])
  targetType: string;
  @IsString() @MaxLength(64) @IsNotEmpty() targetId: string;
  @IsString() @MaxLength(64) @IsNotEmpty() reason: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}
export class ReviewReportDto {
  @IsIn(['reviewing', 'resolved', 'rejected']) status:
    'reviewing' | 'resolved' | 'rejected';
  @IsString() @IsNotEmpty() @MaxLength(2000) resolutionReason: string;
}
export function pageResult<T>(items: T[], total: number, query: PageDto) {
  return {
    items,
    total,
    page: query.page,
    limit: query.limit,
    totalPages: Math.ceil(total / query.limit),
  };
}
