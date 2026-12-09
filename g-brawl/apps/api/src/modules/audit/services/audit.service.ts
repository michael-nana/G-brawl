import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../prisma/generated/client.js';
import { PrismaService } from '../../prisma/services/prisma.service.js';
import type { AuditQueryDto } from '../dto/audit-query.dto.js';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    userId?: string | null;
    action: string;
    entity?: string | null;
    entityId?: string | null;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void> {
    await this.prisma.auditLog.create({ data: {
      userId: input.userId ?? null,
      action: input.action,
      entity: input.entity ?? null,
      entityId: input.entityId ?? null,
      ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
    } });
  }

  async list({ page, limit }: AuditQueryDto) {
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' }, skip, take: limit,
        include: { user: { select: { id: true, nickname: true } } },
      }),
      this.prisma.auditLog.count(),
    ]);
    return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)), items };
  }
}
