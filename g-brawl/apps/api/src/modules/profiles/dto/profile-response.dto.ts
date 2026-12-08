import type { Avatar, User } from '../../../prisma/generated/client.js';
import type { AvatarCategory } from '../../../prisma/generated/enums.js';

type UserWithAvatar = User & { avatar: Avatar | null };
type Grade = 'Bronze' | 'Argent' | 'Or' | 'Platine' | 'Diamant';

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
  lifetimePoints!: number;
  grade!: Grade;

  static from(user: UserWithAvatar): ProfileResponseDto {
    const dto = new ProfileResponseDto();
    dto.id = user.id;
    dto.nickname = user.nickname;
    dto.avatar = user.avatar ? ProfileAvatarDto.from(user.avatar) : null;
    dto.balance = user.balance;
    dto.lifetimePoints = user.lifetimePoints;
    dto.grade = this.gradeFor(user.lifetimePoints);
    return dto;
  }

  private static gradeFor(points: number): Grade {
    if (points >= 2000) return 'Diamant';
    if (points >= 1000) return 'Platine';
    if (points >= 500) return 'Or';
    if (points >= 200) return 'Argent';
    return 'Bronze';
  }
}
