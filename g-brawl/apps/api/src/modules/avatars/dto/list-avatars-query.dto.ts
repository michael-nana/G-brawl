import { IsEnum, IsOptional } from 'class-validator';
import { AvatarCategory } from '../../../prisma/generated/enums.js';

export class ListAvatarsQueryDto {
  @IsOptional()
  @IsEnum(AvatarCategory)
  category?: AvatarCategory;
}
