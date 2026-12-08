import { Avatar } from '../../../prisma/generated/client.js';
import { AvatarCategory } from '../../../prisma/generated/enums.js';

export class AvatarResponseDto {
  id!: string;
  name!: string;
  category!: AvatarCategory;
  imageUrl!: string;
  isActive!: boolean;
  createdAt!: Date;
  updatedAt!: Date;

  static from(avatar: Avatar): AvatarResponseDto {
    const dto = new AvatarResponseDto();
    dto.id = avatar.id;
    dto.name = avatar.name;
    dto.category = avatar.category;
    dto.imageUrl = avatar.imageUrl;
    dto.isActive = avatar.isActive;
    dto.createdAt = avatar.createdAt;
    dto.updatedAt = avatar.updatedAt;
    return dto;
  }
}
