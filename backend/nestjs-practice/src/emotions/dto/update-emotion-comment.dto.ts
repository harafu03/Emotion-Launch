import { PartialType } from '@nestjs/mapped-types';
import { CreateEmotionCommentDto } from './create-emotion-comment.dto.js';

export class UpdateEmotionCommentDto extends PartialType(
  CreateEmotionCommentDto,
  { skipNullProperties: false },
) {}
