import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { UserPresenter, presentableUserSelect, toPresentable } from './user-presenter.service.js';
import { ApiError } from '../common/errors.js';
import { isUniqueViolation } from '../prisma/prisma.module.js';
import type { UpdatePrivacyInput } from './privacy.schemas.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';

const privacySelect = {
  locationSharing: true,
  discoverable: true,
  showDistance: true,
  showOnlineStatus: true,
  showAge: true,
  showReadReceipts: true,
  shareVisits: true,
  whoCanMessage: true,
  radiusKm: true,
  ageMin: true,
  ageMax: true,
} as const;

@Injectable()
export class PrivacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
  ) {}

  async get(userId: string) {
    return this.prisma.userPrivacySettings.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: privacySelect,
    });
  }

  async update(userId: string, input: UpdatePrivacyInput) {
    const current = await this.get(userId);
    const ageMin = input.ageMin ?? current.ageMin;
    const ageMax = input.ageMax ?? current.ageMax;
    if (input.discoverable === false && current.discoverable) await this.entitlements.require(userId, 'incognito');
    if (ageMin > ageMax) throw ApiError.badRequest('age_range_invalid', 'Minimum age must not exceed maximum age');
    return this.prisma.userPrivacySettings.update({ where: { userId }, data: input, select: privacySelect });
  }

  // ─── Blocking ──────────────────────────────────────────────────────────────

  /**
   * Blocking is immediate and two-way: neither side can find, view or message the other.
   * Private-album access is withdrawn both ways, waves and visits removed, and their
   * conversation disappears from both lists (it comes back, unchanged, if unblocked).
   */
  async block(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) throw ApiError.badRequest('cannot_block_self', 'You cannot block yourself');
    const target = await this.prisma.user.findUnique({ where: { id: blockedId }, select: { id: true } });
    if (!target) throw ApiError.notFound('user_not_found', 'User not found');

    const pair = [
      { senderId: blockerId, recipientId: blockedId },
      { senderId: blockedId, recipientId: blockerId },
    ];
    try {
      await this.prisma.$transaction([
        this.prisma.userBlock.create({ data: { blockerId, blockedId } }),
        this.prisma.privateAlbumAccess.deleteMany({
          where: {
            OR: [
              { ownerId: blockerId, viewerId: blockedId },
              { ownerId: blockedId, viewerId: blockerId },
            ],
          },
        }),
        this.prisma.wave.deleteMany({ where: { OR: pair } }),
        this.prisma.profileVisit.deleteMany({
          where: {
            OR: [
              { visitorId: blockerId, visitedId: blockedId },
              { visitorId: blockedId, visitedId: blockerId },
            ],
          },
        }),
        this.prisma.follow.deleteMany({
          where: {
            OR: [
              { followerId: blockerId, followeeId: blockedId },
              { followerId: blockedId, followeeId: blockerId },
            ],
          },
        }),
      ]);
    } catch (error) {
      if (isUniqueViolation(error)) return; // already blocked: idempotent
      throw error;
    }

    const conversation = await this.prisma.conversation.findFirst({
      where: { AND: [{ members: { some: { userId: blockerId } } }, { members: { some: { userId: blockedId } } }] },
      select: { id: true },
    });
    if (conversation) {
      this.realtime.toUsers([blockerId, blockedId], 'conversation:removed', { conversationId: conversation.id });
    }
  }

  async unblock(blockerId: string, blockedId: string) {
    await this.prisma.userBlock.deleteMany({ where: { blockerId, blockedId } });
  }

  async listBlocked(blockerId: string) {
    const rows = await this.prisma.userBlock.findMany({
      where: { blockerId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, blocked: { select: presentableUserSelect } },
    });
    return Promise.all(
      rows.map(async (row) => ({
        blockedAt: row.createdAt.toISOString(),
        // Blocked users are shown without presence or distance.
        user: await this.presenter.card({ ...toPresentable(row.blocked), showOnlineStatus: false }, false),
      })),
    );
  }
}
