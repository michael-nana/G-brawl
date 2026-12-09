import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import type { LeaderboardQueryDto } from '../dto/leaderboard-query.dto.js';

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, { page, limit }: LeaderboardQueryDto) {
    const skip = (page - 1) * limit;
    const [users, total, currentUser] = await Promise.all([
      this.prisma.user.findMany({
        orderBy: [{ balance: 'desc' }, { nicknameLower: 'asc' }, { id: 'asc' }],
        skip,
        take: limit,
        select: {
          id: true,
          nickname: true,
          balance: true,
          avatar: { select: { id: true, name: true, imageUrl: true } },
        },
      }),
      this.prisma.user.count(),
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, balance: true, nicknameLower: true } }),
    ]);

    const myRank = currentUser
      ? await this.prisma.user.count({
          where: {
            OR: [
              { balance: { gt: currentUser.balance } },
              { balance: currentUser.balance, nicknameLower: { lt: currentUser.nicknameLower } },
            ],
          },
        }).then((ahead) => ahead + 1)
      : null;

    return {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      myRank,
      myBalance: currentUser?.balance ?? null,
      items: users.map((user, index) => ({ ...user, rank: skip + index + 1 })),
    };
  }
}
