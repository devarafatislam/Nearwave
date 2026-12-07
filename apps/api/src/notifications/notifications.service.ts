import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { PushService, type PushPayload } from './push.service.js';
import { UserPresenter, presentableUserSelect, toPresentable } from '../privacy/user-presenter.service.js';
import type { NotificationType, DevicePlatform } from '../generated/prisma/enums.js';
import { Prisma } from '../generated/prisma/client.js';

export interface NotifyInput {
  userId: string;
  type: NotificationType;
  actorId?: string;
  data?: Record<string, string>;
  push?: Omit<PushPayload, 'data'>;
  /** Skip the push when the user has the app open (a live socket). Default true. */
  pushOnlyWhenOffline?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly presence: PresenceService,
    private readonly push: PushService,
    private readonly presenter: UserPresenter,
  ) {}

  async notify(input: NotifyInput): Promise<void> {
    const data = input.data ?? {};
    const row = await this.prisma.notification.create({
      data: { userId: input.userId, type: input.type, actorId: input.actorId, data },
    });
    const unreadCount = await this.prisma.notification.count({ where: { userId: input.userId, readAt: null } });
    this.realtime.toUser(input.userId, 'notification:new', { notification: await this.present(row), unreadCount });

    if (input.push) {
      const online = input.pushOnlyWhenOffline !== false && (await this.presence.isOnline(input.userId));
      if (!online) this.push.sendToUser(input.userId, { ...input.push, data: { type: input.type, ...data } });
    }
  }

  /** Push only (no in-app notification row), e.g. for every new chat message. */
  async pushIfOffline(userId: string, payload: PushPayload) {
    if (!(await this.presence.isOnline(userId))) this.push.sendToUser(userId, payload);
  }

  async list(userId: string, before?: string, limit = 30) {
    const rows = await this.prisma.notification.findMany({
      where: { userId, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: { actor: { select: presentableUserSelect } },
    });
    const page = rows.slice(0, limit);
    return {
      items: await Promise.all(page.map((row) => this.present(row))),
      nextCursor: rows.length > limit ? page[page.length - 1]!.id : null,
    };
  }

  async markRead(userId: string, ids?: string[]) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids ? { id: { in: ids } } : {}) },
      data: { readAt: new Date() },
    });
  }

  /** Numbers for the tab-bar badges, in one round trip. */
  async badges(userId: string) {
    const [notifications, albumRequests, waves, messages] = await Promise.all([
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      // People waiting for an answer about your private album (blocks remove their rows).
      this.prisma.privateAlbumAccess.count({
        where: { ownerId: userId, status: 'PENDING', viewer: { status: 'ACTIVE', onboardedAt: { not: null } } },
      }),
      this.prisma.wave.count({ where: { recipientId: userId, seenAt: null } }),
      this.prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*)::bigint AS n
        FROM conversation_members me
        JOIN conversation_members other ON other.conversation_id = me.conversation_id AND other.user_id <> me.user_id
        JOIN messages m ON m.conversation_id = me.conversation_id
        WHERE me.user_id = ${userId}::uuid
          AND m.sender_id <> me.user_id
          AND m.created_at > COALESCE(me.last_read_at, '-infinity'::timestamptz)
          AND NOT EXISTS (SELECT 1 FROM user_blocks b
                          WHERE (b.blocker_id = me.user_id AND b.blocked_id = other.user_id)
                             OR (b.blocker_id = other.user_id AND b.blocked_id = me.user_id))`,
    ]);
    return { notifications, albumRequests, waves, messages: Number(messages[0]?.n ?? 0) };
  }

  async registerDevice(userId: string, token: string, platform: DevicePlatform) {
    // A token moves to whoever signs in on that device last.
    await this.prisma.deviceToken.upsert({
      where: { token },
      create: { userId, token, platform },
      update: { userId, platform, lastSeenAt: new Date() },
    });
  }

  async unregisterDevice(userId: string, token: string) {
    await this.prisma.deviceToken.deleteMany({ where: { userId, token } });
  }

  private async present(row: {
    id: string;
    type: NotificationType;
    data: Prisma.JsonValue;
    readAt: Date | null;
    createdAt: Date;
    actor?: Parameters<typeof toPresentable>[0] | null;
  }) {
    return {
      id: row.id,
      type: row.type,
      data: row.data,
      read: row.readAt !== null,
      createdAt: row.createdAt.toISOString(),
      actor: row.actor ? await this.presenter.card(toPresentable(row.actor), false) : null,
    };
  }
}
