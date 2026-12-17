import { Role, User } from '../../../prisma/generated/client.js';

export class AuthUserDto {
  id!: string;
  email!: string;
  nickname!: string;
  role!: Role;
  avatarId!: string | null;
  balance!: number;
  createdAt!: Date;

  static from(user: User): AuthUserDto {
    const dto = new AuthUserDto();
    dto.id = user.id;
    dto.email = user.email;
    dto.nickname = user.nickname;
    dto.role = user.role;
    dto.avatarId = user.avatarId;
    dto.balance = user.balance;
    dto.createdAt = user.createdAt;
    return dto;
  }
}

export class AuthResponseDto {
  accessToken!: string;
  refreshToken!: string;
  tokenType = 'Bearer';
  user!: AuthUserDto;

  static from(user: User, accessToken: string, refreshToken: string): AuthResponseDto {
    const dto = new AuthResponseDto();
    dto.accessToken = accessToken;
    dto.refreshToken = refreshToken;
    dto.user = AuthUserDto.from(user);
    return dto;
  }
}
