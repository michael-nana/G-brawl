import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../../prisma/generated/client.js';
import { PointReason } from '../../../prisma/generated/enums.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';

@Injectable()
export class PointsService {
  constructor(private readonly prisma: PrismaService) {}

  async award(tx: Prisma.TransactionClient, userId: string, gameId: string, amount: number, reason: PointReason): Promise<void> {
    if (amount <= 0) return;
    await tx.user.update({ where: { id: userId }, data: { balance: { increment: amount } } });
    await tx.pointTransaction.create({ data: { userId, gameId, amount, reason } });
  }

  async spend(tx: Prisma.TransactionClient, userId: string, gameId: string | null, amount: number, reason: PointReason = PointReason.POWER_UP_PURCHASE): Promise<{ transactionId: string; balance: number }> {
    const changed = await tx.user.updateMany({ where: { id: userId, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
    if (changed.count !== 1) throw new ConflictException({ code: 'INSUFFICIENT_POINTS', message: "Tu n'as pas assez de points pour cet achat." });
    const transaction = await tx.pointTransaction.create({ data: { userId, gameId, amount: -amount, reason } });
    const user = await tx.user.findUnique({ where: { id: userId }, select: { balance: true } });
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    return { transactionId: transaction.id, balance: user.balance };
  }

  async getMyPoints(userId: string) {
    const [user, transactions] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { balance: true } }),
      this.prisma.pointTransaction.findMany({
        where: { userId }, orderBy: { createdAt: 'desc' }, take: 30,
        select: { id: true, gameId: true, amount: true, reason: true, createdAt: true },
      }),
    ]);
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    return { ...user, transactions };
  }
}
