import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Avatar, AvatarCategory } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { CreateAvatarDto } from '../dto/create-avatar.dto.js';
import { UpdateAvatarDto } from '../dto/update-avatar.dto.js';

@Injectable()
export class AvatarsService {
  constructor(private readonly prisma: PrismaService) {}

  list(category?: AvatarCategory): Promise<Avatar[]> {
    return this.prisma.avatar.findMany({
      where: { isActive: true, ...(category ? { category } : {}) },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  async getById(id: string): Promise<Avatar> {
    const avatar = await this.prisma.avatar.findFirst({
      where: { id, isActive: true },
    });
    if (!avatar) {
      throw new NotFoundException('Avatar not found');
    }
    return avatar;
  }

  async create(dto: CreateAvatarDto): Promise<Avatar> {
    try {
      return await this.prisma.avatar.create({ data: dto });
    } catch (error) {
      this.throwIfNameConflict(error);
      throw error;
    }
  }

  async update(id: string, dto: UpdateAvatarDto): Promise<Avatar> {
    const data = Object.fromEntries(
      Object.entries(dto).filter(([, value]) => value !== undefined),
    );
    if (Object.keys(data).length === 0) {
      throw new ConflictException('Provide at least one avatar field to update');
    }

    try {
      return await this.prisma.avatar.update({ where: { id }, data });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Avatar not found');
      }
      this.throwIfNameConflict(error);
      throw error;
    }
  }

  async delete(id: string): Promise<string> {
    try {
      const avatar = await this.prisma.avatar.update({
        where: { id },
        data: { isActive: false },
      });
      return avatar.id;
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) {
        throw new NotFoundException('Avatar not found');
      }
      throw error;
    }
  }

  private throwIfNameConflict(error: unknown): void {
    if (this.hasPrismaCode(error, 'P2002')) {
      throw new ConflictException('An avatar with this name already exists');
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
