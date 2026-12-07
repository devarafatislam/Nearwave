import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RelationsService } from '../privacy/relations.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { UserPresenter, presentableUserSelect, toPresentable } from '../privacy/user-presenter.service.js';
import { ApiError } from '../common/errors.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import { DiscoveryRepository } from '../discovery/discovery.repository.js';
import { isUniqueViolation } from '../prisma/prisma.module.js';

const WAVE_COOLDOWN_MS = 24 * 3600 * 1000;
const activeOnboarded = { status: 'ACTIVE' as const, onboardedAt: { not: null } };

/** Light-touch signals: waves ("hello" without words) and profile visitors. */
@Injectable()
export class SocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly relations: RelationsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly presence: PresenceService,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
    private readonly discovery: DiscoveryRepository,
  ) {}

  // ─── Follow (favourites) ───────────────────────────────────────────────────

  /** Idempotent. Following only bookmarks someone: it never opens a chat by itself. */
  async follow(followerId: string, followeeId: string) {
    if (followerId === followeeId) throw ApiError.badRequest('cannot_follow_self', 'You cannot follow yourself');
    if (!(await this.relations.canView(followerId, followeeId))) throw ApiError.notFound('user_not_found', 'User not found');
    const created = await this.prisma.follow
      .create({ data: { followerId, followeeId }, select: { createdAt: true } })
      .then(() => true)
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) return false; // already following
        throw error;
      });
    if (created) {
      await this.notifications.notify({ userId: followeeId, type: 'NEW_FOLLOWER', actorId: followerId, data: { userId: followerId } });
    }
    return { following: true };
  }

  async unfollow(followerId: string, followeeId: string) {
    await this.prisma.follow.deleteMany({ where: { followerId, followeeId } });
    return { following: false };
  }

  /** People this member follows (their "favourites"), most recent first. */
  async following(userId: string) {
    const rows = await this.prisma.follow.findMany({
      where: {
        followerId: userId,
        followee: { ...activeOnboarded, blocking: { none: { blockedId: userId } }, blockedBy: { none: { blockerId: userId } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { createdAt: true, followee: { select: presentableUserSelect } },
    });
    return this.withCards(rows.map((row) => ({ at: row.createdAt, isNew: false, user: row.followee })), userId);
  }

  async followers(userId: string) {
    const rows = await this.prisma.follow.findMany({
      where: {
        followeeId: userId,
        follower: { ...activeOnboarded, blocking: { none: { blockedId: userId } }, blockedBy: { none: { blockerId: userId } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: { createdAt: true, follower: { select: presentableUserSelect } },
    });
    return this.withCards(rows.map((row) => ({ at: row.createdAt, isNew: false, user: row.follower })), userId);
  }

  async wave(senderId: string, recipientId: string) {
    if (senderId === recipientId) throw ApiError.badRequest('cannot_wave_self', 'You cannot wave at yourself');
    const target = await this.prisma.user.findFirst({
      where: { id: recipientId, ...activeOnboarded, privacy: { discoverable: true } },
      select: { id: true },
    });
    if (!target || (await this.relations.isBlockedEitherWay(senderId, recipientId))) {
      throw ApiError.notFound('user_not_found', 'User not found');
    }
    const existing = await this.prisma.wave.findUnique({ where: { senderId_recipientId: { senderId, recipientId } } });
    if (existing && Date.now() - existing.createdAt.getTime() < WAVE_COOLDOWN_MS) {
      throw ApiError.conflict('already_waved', 'You already waved today');
    }
    const now = new Date();
    await this.prisma.wave.upsert({
      where: { senderId_recipientId: { senderId, recipientId } },
      create: { senderId, recipientId, createdAt: now },
      update: { createdAt: now, seenAt: null },
    });
    const sender = await this.prisma.userProfile.findUnique({ where: { userId: senderId }, select: { displayName: true } });
    this.realtime.toUser(recipientId, 'wave:new', { fromUserId: senderId });
    await this.notifications.notify({
      userId: recipientId,
      type: 'WAVE',
      actorId: senderId,
      data: { userId: senderId },
      push: { title: 'Someone waved 👋', body: `${sender?.displayName ?? 'Someone nearby'} waved at you` },
    });
    return { wavedAt: now.toISOString() };
  }

  async receivedWaves(userId: string) {
    const rows = await this.prisma.wave.findMany({
      where: {
        recipientId: userId,
        sender: { ...activeOnboarded, blocking: { none: { blockedId: userId } }, blockedBy: { none: { blockerId: userId } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { createdAt: true, seenAt: true, sender: { select: presentableUserSelect } },
    });
    await this.prisma.wave.updateMany({ where: { recipientId: userId, seenAt: null }, data: { seenAt: new Date() } });
    return this.withCards(rows.map((row) => ({ at: row.createdAt, isNew: row.seenAt === null, user: row.sender })));
  }

  /** Reciprocal: only people who share their own visits can see who visited them. */
  async visitors(userId: string) {
    await this.entitlements.require(userId, 'see_visitors');
    const prefs = await this.prisma.userPrivacySettings.findUnique({ where: { userId }, select: { shareVisits: true } });
    if (!prefs?.shareVisits) {
      throw ApiError.forbidden('visits_hidden', 'Turn on "Share profile visits" to see who visited you');
    }
    const rows = await this.prisma.profileVisit.findMany({
      where: {
        visitedId: userId,
        visitedAt: { gt: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
        visitor: {
          ...activeOnboarded,
          privacy: { shareVisits: true },
          blocking: { none: { blockedId: userId } },
          blockedBy: { none: { blockerId: userId } },
        },
      },
      orderBy: { visitedAt: 'desc' },
      take: 100,
      select: { visitedAt: true, visitor: { select: presentableUserSelect } },
    });
    return this.withCards(rows.map((row) => ({ at: row.visitedAt, isNew: false, user: row.visitor })));
  }

  /** Cards for a list of people; with `viewerId`, each card carries the (bucketed) distance too. */
  private async withCards(rows: { at: Date; isNew: boolean; user: Parameters<typeof toPresentable>[0] }[], viewerId?: string) {
    const ids = rows.map((row) => row.user.id);
    const [online, distances] = await Promise.all([
      this.presence.onlineAmong(ids),
      viewerId ? this.discovery.distancesFrom(viewerId, ids) : Promise.resolve(new Map<string, number>()),
    ]);
    return Promise.all(
      rows.map(async (row) => ({
        at: row.at.toISOString(),
        isNew: row.isNew,
        user: await this.presenter.card(toPresentable(row.user, distances.get(row.user.id) ?? null), online.has(row.user.id)),
      })),
    );
  }
}
