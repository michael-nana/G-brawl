import type { Avatar, User } from '../../../prisma/generated/client.js';
import type { AvatarCategory } from '../../../prisma/generated/enums.js';

type UserWithAvatar = User & { avatar: Avatar | null };
type Grade = 'Pigeonneau' | 'Roucouleur' | 'Plumeur' | 'Voyageur' | 'Brawler' | 'Légende';

export class ProfileAvatarDto {
  id!: string;
  name!: string;
  category!: AvatarCategory;
  imageUrl!: string;

  static from(avatar: Avatar): ProfileAvatarDto {
    const dto = new ProfileAvatarDto();
    dto.id = avatar.id;
    dto.name = avatar.name;
    dto.category = avatar.category;
    dto.imageUrl = avatar.imageUrl;
    return dto;
  }
}

export class ProfileResponseDto {
  id!: string;
  nickname!: string;
  avatar!: ProfileAvatarDto | null;
  balance!: number;
  grade!: Grade;

  static from(user: UserWithAvatar): ProfileResponseDto {
    const dto = new ProfileResponseDto();
    dto.id = user.id;
    dto.nickname = user.nickname;
    dto.avatar = user.avatar ? ProfileAvatarDto.from(user.avatar) : null;
    dto.balance = user.balance;
    dto.grade = this.gradeFor(user.balance);
    return dto;
  }

  private static gradeFor(points: number): Grade {
    if (points >= 1000) return 'Légende';
    if (points >= 500) return 'Brawler';
    if (points >= 300) return 'Voyageur';
    if (points >= 150) return 'Plumeur';
    if (points >= 50) return 'Roucouleur';
    return 'Pigeonneau';
  }
}
