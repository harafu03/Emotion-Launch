import { IsIn, IsInt, IsUUID, Min } from 'class-validator';
import { TextDto } from '../../common/api.dto.js';

export class ConversationRequestDto {
  @IsInt() @Min(1) commentId: number;
}
export class ConversationActionDto {
  @IsIn(['accept', 'reject', 'cancel', 'close']) action:
    'accept' | 'reject' | 'cancel' | 'close';
}
export class ConversationMessageDto extends TextDto {
  @IsUUID('4') requestId: string;
}
