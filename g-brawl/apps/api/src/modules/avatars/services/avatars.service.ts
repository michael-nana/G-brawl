import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Avatar, AvatarCategory } from '../../../prisma/generated/client.js';
import { PointReason } from '../../../prisma/generated/enums.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import { PointsService } from '../../points/services/points.service.js';
import { CreateAvatarDto } from '../dto/create-avatar.dto.js';
import { UpdateAvatarDto } from '../dto/update-avatar.dto.js';

@Injectable()
export class AvatarsService {
  constructor(private readonly prisma: PrismaService, private readonly points: PointsService) {}

  async list(userId: string, category?: AvatarCategory): Promise<Array<Avatar & { owned: boolean }>> {
    const avatars = await this.prisma.avatar.findMany({
      where: { isActive: true, ...(category ? { category } : {}) },
      include: { owners: { where: { userId }, select: { userId: true } } },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    return avatars.map(({ owners, ...avatar }) => ({ ...avatar, owned: avatar.price === 0 || owners.length > 0 }));
  }

  async getById(id: string): Promise<Avatar> {
    const avatar = await this.prisma.avatar.findFirst({ where: { id, isActive: true } });
    if (!avatar) throw new NotFoundException('Avatar not found');
    return avatar;
  }

  async create(dto: CreateAvatarDto): Promise<Avatar> {
    try { return await this.prisma.avatar.create({ data: { ...dto, price: dto.price ?? 0 } }); }
    catch (error) { this.throwIfNameConflict(error); throw error; }
  }

  async update(id: string, dto: UpdateAvatarDto): Promise<Avatar> {
    const data = Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined));
    if (Object.keys(data).length === 0) throw new ConflictException('Provide at least one avatar field to update');
    try { return await this.prisma.avatar.update({ where: { id }, data }); }
    catch (error) {
      if (this.hasPrismaCode(error, 'P2025')) throw new NotFoundException('Avatar not found');
      this.throwIfNameConflict(error); throw error;
    }
  }

  async purchase(userId: string, id: string): Promise<{ avatarId: string; price: number; balance: number; alreadyOwned: boolean }> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const avatar = await tx.avatar.findFirst({ where: { id, isActive: true } });
        if (!avatar) throw new NotFoundException('Avatar not found');
        const existing = await tx.avatarOwnership.findUnique({ where: { userId_avatarId: { userId, avatarId: id } } });
        if (existing) {
          const user = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { balance: true } });
          return { avatarId: id, price: avatar.price, balance: user.balance, alreadyOwned: true };
        }
        const debit = avatar.price > 0
          ? await this.points.spend(tx, userId, null, avatar.price, PointReason.AVATAR_PURCHASE)
          : null;
        await tx.avatarOwnership.create({ data: { userId, avatarId: id } });
        if (avatar.price > 0) {
          await tx.auditLog.create({
            data: {
              userId,
              action: 'AVATAR_PURCHASED',
              entity: 'Avatar',
              entityId: id,
              metadata: { price: avatar.price },
            },
          });
        }
        const balance = debit?.balance ?? (await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { balance: true } })).balance;
        return { avatarId: id, price: avatar.price, balance, alreadyOwned: false };
      });
    } catch (error) {
      if (this.hasPrismaCode(error, 'P2002')) {
        const [ownership, user] = await Promise.all([
          this.prisma.avatarOwnership.findUnique({ where: { userId_avatarId: { userId, avatarId: id } } }),
          this.prisma.user.findUnique({ where: { id: userId }, select: { balance: true } }),
        ]);
        if (ownership && user) {
          const avatar = await this.prisma.avatar.findUniqueOrThrow({ where: { id }, select: { price: true } });
          return { avatarId: id, price: avatar.price, balance: user.balance, alreadyOwned: true };
        }
      }
      throw error;
    }
  }

  async delete(id: string): Promise<string> {
    try { return (await this.prisma.avatar.update({ where: { id }, data: { isActive: false } })).id; }
    catch (error) { if (this.hasPrismaCode(error, 'P2025')) throw new NotFoundException('Avatar not found'); throw error; }
  }

  private throwIfNameConflict(error: unknown): void {
    if (this.hasPrismaCode(error, 'P2002')) throw new ConflictException('An avatar with this name already exists');
  }

  private hasPrismaCode(error: unknown, code: string): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }
}
