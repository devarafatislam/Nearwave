import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { pairKey } from '../common/pair-key.js';

/** Relationship checks shared by discovery, profiles, messaging and realtime. */
@Injectable()
export class RelationsService {
  constructor(private readonly prisma: PrismaService) {}

  async isBlockedEitherWay(a: string, b: string): Promise<boolean> {
    const row = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
      select: { blockerId: true },
    });
    return row !== null;
  }

  /**
   * Whether `viewerId` may see `targetId` at all (profile, moments, follow): the target is an
   * active, onboarded member with no block either way, and is either discoverable or already in
   * touch with the viewer (a conversation). Same rule as opening a profile.
   */
  async canView(viewerId: string, targetId: string): Promise<boolean> {
    if (viewerId === targetId) return true;
    const target = await this.prisma.user.findFirst({
      where: { id: targetId, status: 'ACTIVE', onboardedAt: { not: null }, profile: { isNot: null } },
      select: { privacy: { select: { discoverable: true } } },
    });
    if (!target || (await this.isBlockedEitherWay(viewerId, targetId))) return false;
    if (target.privacy?.discoverable) return true;
    const conversation = await this.prisma.conversation.findUnique({ where: { pairKey: pairKey(viewerId, targetId) }, select: { id: true } });
    return conversation !== null;
  }

  async conversationPartners(userId: string): Promise<string[]> {
    const rows = await this.prisma.conversationMember.findMany({
      where: { conversation: { members: { some: { userId } } }, userId: { not: userId } },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }
}
