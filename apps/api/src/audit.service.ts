import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';

type Db = PrismaService | Prisma.TransactionClient;

export interface AuditInput {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async write(db: Db, input: AuditInput): Promise<void> {
    await db.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        details: (input.details ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async list(params: { action?: string; page: number; pageSize: number }) {
    const where = params.action ? { action: params.action } : {};
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.pageSize,
        take: params.pageSize,
        include: { actor: { select: { email: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return {
      total,
      page: params.page,
      pageSize: params.pageSize,
      items: rows.map((r) => ({
        id: String(r.id),
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        details: (r.details as Record<string, unknown> | null) ?? null,
        createdAt: r.createdAt.toISOString(),
        actorEmail: r.actor?.email ?? null,
      })),
    };
  }
}
