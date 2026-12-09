import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { ProfileResponseDto } from '../dto/profile-response.dto.js';
import { UpdateProfileDto } from '../dto/update-profile.dto.js';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProfile(userId: string): Promise<ProfileResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { avatar: true },
    });
    if (!user) {
      throw new NotFoundException('Profile not found');
    }
    return ProfileResponseDto.from(user);
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<ProfileResponseDto> {
    if (Object.keys(dto).length === 0) {
      throw new BadRequestException('Provide a nickname or avatarId to update');
    }

    const data: {
      nickname?: string;
      nicknameLower?: string;
      avatar?: { disconnect?: true; connect?: { id: string } };
    } = {};

    if (dto.nickname !== undefined) {
      const nickname = dto.nickname.normalize('NFKC').trim();
      data.nickname = nickname;
      data.nicknameLower = nickname.toLocaleLowerCase('fr-FR');
    }

    if (dto.avatarId !== undefined) {
      if (dto.avatarId === null) {
        data.avatar = { disconnect: true };
      } else {
        const avatar = await this.prisma.avatar.findFirst({
          where: { id: dto.avatarId, isActive: true, OR: [{ price: 0 }, { owners: { some: { userId } } }] },
          select: { id: true },
        });
        if (!avatar) {
          throw new BadRequestException('Avatar does not exist or is inactive');
        }
        data.avatar = { connect: { id: avatar.id } };
      }
    }

    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data,
        include: { avatar: true },
      });
      return ProfileResponseDto.from(user);
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        throw new ConflictException('Nickname is already in use');
      }
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Profile not found');
      }
      throw error;
    }
  }

  private hasPrismaCode(error: unknown, code: string): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === code
    );
  }
}

