import { Avatar } from '../../../prisma/generated/client.js';
import { AvatarCategory } from '../../../prisma/generated/enums.js';

export class AvatarResponseDto {
  id!: string;
  name!: string;
  category!: AvatarCategory;
  imageUrl!: string;
  isActive!: boolean;
  price!: number;
  owned?: boolean;
  createdAt!: Date;
  updatedAt!: Date;

  static from(avatar: Avatar, owned?: boolean): AvatarResponseDto {
    const dto = new AvatarResponseDto();
    dto.id = avatar.id;
    dto.name = avatar.name;
    dto.category = avatar.category;
    dto.imageUrl = avatar.imageUrl;
    dto.isActive = avatar.isActive;
    dto.price = avatar.price;
    if (owned !== undefined) dto.owned = owned;
    dto.createdAt = avatar.createdAt;
    dto.updatedAt = avatar.updatedAt;
    return dto;
  }
}
