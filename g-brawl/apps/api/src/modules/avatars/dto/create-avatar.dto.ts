import { IsEnum, IsString, Length } from 'class-validator';
import { AvatarCategory } from '../../../prisma/generated/enums.js';

export class CreateAvatarDto {
  @IsString()
  @Length(1, 80)
  name!: string;

  @IsEnum(AvatarCategory)
  category!: AvatarCategory;

  @IsString()
  @Length(1, 2048)
  imageUrl!: string;
}
