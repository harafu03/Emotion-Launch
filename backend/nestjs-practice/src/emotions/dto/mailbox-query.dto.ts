import { IsIn, IsOptional } from 'class-validator';
import { PageDto } from '../../common/api.dto.js';

export class MailboxQueryDto extends PageDto {
  @IsOptional() @IsIn(['all', 'archived', 'active']) folder:
    'all' | 'archived' | 'active' = 'all';
}
