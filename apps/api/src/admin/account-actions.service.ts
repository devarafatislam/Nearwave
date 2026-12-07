import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { AuthService } from '../auth/auth.service.js';
import { ApiError } from '../common/errors.js';
import { AdminAuditService } from './admin-audit.service.js';

const DAY_MS = 24 * 3600 * 1000;

/**
 * Suspending, banning and reinstating accounts. A suspension is temporary when it has a number of
 * days (the account comes back by itself afterwards, see UsersRepository) and lasts until a
 * moderator reinstates it otherwise. A ban is permanent: the account can no longer sign in.
 * Either way every session ends at once and open sockets are closed.
 */
@Injectable()
export class AccountActionsService {
  private readonly logger = new Logger(AccountActionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly auth: AuthService,
    private readonly audit: AdminAuditService,
  ) {}

  /** `adminId` is null for automatic suspensions (underage report, report waves). */
  async suspend(adminId: string | null, userId: string, input: { days?: number; reason: string }) {
    await this.assertTarget(adminId, userId);
    const suspendedUntil = input.days ? new Date(Date.now() + input.days * DAY_MS) : null;
    await this.prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED', suspendedUntil } });
    await this.endSessions(userId, 'account_suspended');
    if (adminId) await this.audit.record(adminId, 'SUSPEND', userId, { days: input.days ?? null, reason: input.reason });
    this.logger.warn(`User ${userId} suspended${input.days ? ` for ${input.days} days` : ''} (${adminId ? `by ${adminId}` : 'automatically'}: ${input.reason})`);
    return { status: 'SUSPENDED' as const, suspendedUntil: suspendedUntil?.toISOString() ?? null };
  }

  async ban(adminId: string, userId: string, reason: string) {
    await this.assertTarget(adminId, userId);
    await this.prisma.user.update({ where: { id: userId }, data: { status: 'BANNED', suspendedUntil: null } });
    await this.endSessions(userId, 'account_banned');
    await this.audit.record(adminId, 'BAN', userId, { reason });
    this.logger.warn(`User ${userId} banned by ${adminId}: ${reason}`);
    return { status: 'BANNED' as const, suspendedUntil: null };
  }

  async reinstate(adminId: string, userId: string, reason: string) {
    await this.assertTarget(adminId, userId);
    await this.prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE', suspendedUntil: null } });
    await this.audit.record(adminId, 'REINSTATE', userId, { reason });
    return { status: 'ACTIVE' as const, suspendedUntil: null };
  }

  private async assertTarget(adminId: string | null, userId: string) {
    if (adminId === userId) throw ApiError.badRequest('cannot_act_on_self', 'You cannot do this to your own account');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw ApiError.notFound('user_not_found', 'User not found');
  }

  private async endSessions(userId: string, reason: string) {
    await this.auth.revokeAll(userId);
    this.realtime.disconnectUser(userId, reason);
  }
}
