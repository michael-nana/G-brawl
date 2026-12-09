import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { AvatarCategory } from '../../../prisma/generated/enums.js';

export class UpdateAvatarDto {
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(1, 80)
  name?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(AvatarCategory)
  category?: AvatarCategory;

  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @Length(1, 2048)
  imageUrl?: string;

  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;

  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(1000000)
  price?: number;
}
