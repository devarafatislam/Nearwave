import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export type AuditAction =
  | 'VIEW_USER'
  | 'VIEW_CONVERSATIONS'
  | 'VIEW_CONVERSATION'
  | 'SUSPEND'
  | 'BAN'
  | 'REINSTATE'
  | 'REMOVE_MEDIA'
  | 'RESOLVE_REPORT';

/**
 * The administrators' trail: every action, and every look at a member's private data. Members'
 * privacy depends on staff access being accountable, so this is written before the data is
 * returned, and it is never edited or deleted by the API.
 */
@Injectable()
export class AdminAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(adminId: string, action: AuditAction, targetUserId: string | null, details: Record<string, unknown> = {}) {
    await this.prisma.adminAuditLog.create({
      data: { adminId, action, targetUserId, details: details as Prisma.InputJsonObject },
    });
  }

  async list(filter: { targetUserId?: string; adminId?: string; before?: string; limit: number }) {
    const rows = await this.prisma.adminAuditLog.findMany({
      where: {
        ...(filter.targetUserId ? { targetUserId: filter.targetUserId } : {}),
        ...(filter.adminId ? { adminId: filter.adminId } : {}),
        ...(filter.before ? { id: { lt: filter.before } } : {}),
      },
      orderBy: { id: 'desc' },
      take: filter.limit + 1,
    });
    const page = rows.slice(0, filter.limit);
    const admins = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(page.map((row) => row.adminId))] } },
      select: { id: true, email: true },
    });
    const emailOf = new Map(admins.map((a) => [a.id, a.email]));
    return {
      items: page.map((row) => ({
        id: row.id,
        adminId: row.adminId,
        adminEmail: emailOf.get(row.adminId) ?? null,
        action: row.action,
        targetUserId: row.targetUserId,
        details: row.details,
        createdAt: row.createdAt.toISOString(),
      })),
      nextCursor: rows.length > filter.limit ? page[page.length - 1]!.id : null,
    };
  }
}
