import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { AccountActionsService } from '../admin/account-actions.service.js';
import { AdminAuditService } from '../admin/admin-audit.service.js';
import { ApiError } from '../common/errors.js';
import type { ReportReason } from '../generated/prisma/enums.js';

export interface ReportInput {
  reason: ReportReason;
  details: string;
  messageId?: string;
  momentId?: string;
  alsoBlock: boolean;
}

export type ModerationAction = 'DISMISS' | 'WARN' | 'SUSPEND' | 'BAN' | 'REINSTATE';

/** Reports from more distinct people than this within a day auto-suspend an account pending review. */
const AUTO_SUSPEND_DISTINCT_REPORTERS = 5;

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly privacy: PrivacyService,
    private readonly storage: StorageService,
    private readonly actions: AccountActionsService,
    private readonly audit: AdminAuditService,
  ) {}

  async report(reporterId: string, reportedId: string, input: ReportInput) {
    if (reporterId === reportedId) throw ApiError.badRequest('cannot_report_self', 'You cannot report yourself');
    const target = await this.prisma.user.findUnique({ where: { id: reportedId }, select: { id: true, status: true } });
    if (!target) throw ApiError.notFound('user_not_found', 'User not found');

    if (input.messageId) {
      // A reported message must really come from the reported user in a conversation with the reporter.
      const message = await this.prisma.message.findFirst({
        where: { id: input.messageId, senderId: reportedId, conversation: { members: { some: { userId: reporterId } } } },
        select: { id: true },
      });
      if (!message) throw ApiError.badRequest('message_invalid', 'That message cannot be reported');
    }
    if (input.momentId) {
      // A reported moment must have been posted by the reported user.
      const moment = await this.prisma.moment.findFirst({ where: { id: input.momentId, authorId: reportedId }, select: { id: true } });
      if (!moment) throw ApiError.badRequest('moment_invalid', 'That moment cannot be reported');
    }

    const duplicate = await this.prisma.userReport.findFirst({
      where: { reporterId, reportedId, status: 'OPEN' },
      select: { id: true },
    });
    const report = duplicate
      ? await this.prisma.userReport.update({
          where: { id: duplicate.id },
          data: { reason: input.reason, details: input.details, messageId: input.messageId ?? null, momentId: input.momentId ?? null },
        })
      : await this.prisma.userReport.create({
          data: {
            reporterId,
            reportedId,
            reason: input.reason,
            details: input.details,
            messageId: input.messageId ?? null,
            momentId: input.momentId ?? null,
          },
        });

    if (input.alsoBlock) await this.privacy.block(reporterId, reportedId);

    // Underage reports and report waves are escalated immediately: suspend until a moderator reviews.
    const distinctReporters = await this.prisma.userReport.groupBy({
      by: ['reporterId'],
      where: { reportedId, status: 'OPEN', createdAt: { gt: new Date(Date.now() - 24 * 3600 * 1000) } },
    });
    if (target.status === 'ACTIVE' && (input.reason === 'UNDERAGE' || distinctReporters.length >= AUTO_SUSPEND_DISTINCT_REPORTERS)) {
      await this.actions.suspend(null, reportedId, { reason: input.reason === 'UNDERAGE' ? 'underage report' : 'multiple reports' });
    }
    return { id: report.id, status: report.status };
  }

  // ─── Admin ────────────────────────────────────────────────────────────────

  /**
   * The report queue, oldest first, with the evidence attached: the reported message (text or
   * image) or moment, when the report names one.
   */
  async listReports(status: 'OPEN' | 'ACTIONED' | 'DISMISSED', limit: number) {
    const rows = await this.prisma.userReport.findMany({
      where: { status },
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      take: limit,
      select: {
        id: true,
        reason: true,
        details: true,
        messageId: true,
        momentId: true,
        status: true,
        createdAt: true,
        resolutionNote: true,
        reporter: { select: { id: true, email: true, profile: { select: { displayName: true } } } },
        reported: {
          select: {
            id: true,
            email: true,
            status: true,
            suspendedUntil: true,
            createdAt: true,
            profile: { select: { displayName: true, bio: true, photoKey: true } },
            _count: { select: { reportsAgainst: true } },
          },
        },
        moment: { select: { body: true, photos: { orderBy: { position: 'asc' }, select: { storageKey: true } } } },
      },
    });
    const messageIds = rows.map((row) => row.messageId).filter((id): id is string => id !== null);
    const messages = await this.prisma.message.findMany({
      where: { id: { in: messageIds } },
      select: { id: true, kind: true, body: true, viewOnce: true, openedAt: true, createdAt: true, attachments: { select: { storageKey: true } } },
    });
    const messageById = new Map(messages.map((m) => [m.id, m]));
    return Promise.all(
      rows.map(async (row) => {
        const message = row.messageId ? messageById.get(row.messageId) : undefined;
        const attachment = message?.attachments[0];
        return {
          id: row.id,
          reason: row.reason,
          details: row.details,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
          resolutionNote: row.resolutionNote,
          reporter: { id: row.reporter.id, email: row.reporter.email, displayName: row.reporter.profile?.displayName ?? null },
          reported: {
            id: row.reported.id,
            email: row.reported.email,
            status: row.reported.status,
            suspendedUntil: row.reported.suspendedUntil?.toISOString() ?? null,
            createdAt: row.reported.createdAt.toISOString(),
            displayName: row.reported.profile?.displayName ?? null,
            bio: row.reported.profile?.bio ?? '',
            photoUrl: row.reported.profile?.photoKey ? await this.storage.shortUrl(row.reported.profile.photoKey) : null,
            reportsAgainst: row.reported._count.reportsAgainst,
          },
          message: message
            ? {
                id: message.id,
                kind: message.kind,
                body: message.body,
                viewOnce: message.viewOnce,
                createdAt: message.createdAt.toISOString(),
                // An opened flash photo's file is already gone.
                imageUrl: attachment && !(message.viewOnce && message.openedAt) ? await this.storage.shortUrl(attachment.storageKey) : null,
              }
            : null,
          moment: row.moment
            ? { id: row.momentId, body: row.moment.body, photos: await Promise.all(row.moment.photos.map((p) => this.storage.shortUrl(p.storageKey))) }
            : null,
        };
      }),
    );
  }

  /** `days` makes a SUSPEND temporary. Every resolution is written to the audit trail. */
  async resolve(adminId: string, reportId: string, action: ModerationAction, note: string, days?: number) {
    const report = await this.prisma.userReport.findUnique({ where: { id: reportId } });
    if (!report) throw ApiError.notFound('report_not_found', 'Report not found');

    switch (action) {
      case 'SUSPEND':
        await this.actions.suspend(adminId, report.reportedId, { days, reason: note });
        break;
      case 'BAN':
        await this.actions.ban(adminId, report.reportedId, note);
        break;
      case 'REINSTATE':
        await this.actions.reinstate(adminId, report.reportedId, note);
        break;
      default:
        break;
    }
    const label = action === 'SUSPEND' && days ? `SUSPEND ${days}d` : action;
    await this.prisma.userReport.update({
      where: { id: reportId },
      data: {
        status: action === 'DISMISS' ? 'DISMISSED' : 'ACTIONED',
        resolvedById: adminId,
        resolvedAt: new Date(),
        resolutionNote: `${label}: ${note}`.slice(0, 1000),
      },
    });
    await this.audit.record(adminId, 'RESOLVE_REPORT', report.reportedId, { reportId, action, days: days ?? null, note });
    this.logger.log(`Report ${reportId} resolved by ${adminId}: ${label}`);
  }
}
