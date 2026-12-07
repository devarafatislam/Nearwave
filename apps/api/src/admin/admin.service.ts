import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { ApiError } from '../common/errors.js';
import { ageOn } from '../common/age.js';
import { profileDetailsSelect, toProfileDetails } from '../common/profile-details.js';
import type { AccountStatus } from '../generated/prisma/enums.js';
import type { Prisma } from '../generated/prisma/client.js';
import { AdminAuditService } from './admin-audit.service.js';

const DAY_MS = 24 * 3600 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MediaKind = 'profile-photo' | 'photo' | 'private-photo' | 'moment';

/**
 * What administrators can see and do. They see a member's whole account, private album and
 * conversations included, so every read of that data is written to the audit trail first.
 * Two things stay out of reach even here: password hashes and exact coordinates (only whether
 * location sharing is on, and when the location was last updated).
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AdminAuditService,
  ) {}

  async stats() {
    const since = new Date(Date.now() - DAY_MS);
    const [users, newToday, activeToday, suspended, banned, openReports, privatePhotos] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { createdAt: { gt: since } } }),
      this.prisma.user.count({ where: { lastActiveAt: { gt: since } } }),
      this.prisma.user.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.user.count({ where: { status: 'BANNED' } }),
      this.prisma.userReport.count({ where: { status: 'OPEN' } }),
      this.prisma.privatePhoto.count(),
    ]);
    return { users, newToday, activeToday, suspended, banned, openReports, privatePhotos };
  }

  /** Finds members by email, display name or exact id; newest first. */
  async searchUsers(input: { q?: string; status?: AccountStatus; before?: string; limit: number }) {
    const q = input.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(input.status ? { status: input.status } : {}),
      ...(input.before ? { id: { lt: input.before } } : {}),
      ...(q
        ? UUID.test(q)
          ? { id: q }
          : {
              OR: [
                { email: { contains: q, mode: 'insensitive' } },
                { profile: { displayName: { contains: q, mode: 'insensitive' } } },
              ],
            }
        : {}),
    };
    const rows = await this.prisma.user.findMany({
      where,
      orderBy: { id: 'desc' },
      take: input.limit + 1,
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        suspendedUntil: true,
        createdAt: true,
        lastActiveAt: true,
        profile: { select: { displayName: true, photoKey: true } },
        _count: { select: { reportsAgainst: true } },
      },
    });
    const page = rows.slice(0, input.limit);
    return {
      items: await Promise.all(
        page.map(async (row) => ({
          id: row.id,
          email: row.email,
          role: row.role,
          status: row.status,
          suspendedUntil: row.suspendedUntil?.toISOString() ?? null,
          displayName: row.profile?.displayName ?? null,
          photoUrl: row.profile?.photoKey ? await this.storage.shortUrl(row.profile.photoKey) : null,
          reportsAgainst: row._count.reportsAgainst,
          createdAt: row.createdAt.toISOString(),
          lastActiveAt: row.lastActiveAt.toISOString(),
        })),
      ),
      nextCursor: rows.length > input.limit ? page[page.length - 1]!.id : null,
    };
  }

  /** The member's whole account. Logged as VIEW_USER. */
  async user(adminId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        suspendedUntil: true,
        emailVerifiedAt: true,
        verifiedAt: true,
        dateOfBirth: true,
        ageVerification: true,
        termsAcceptedAt: true,
        termsVersion: true,
        onboardedAt: true,
        lastActiveAt: true,
        createdAt: true,
        profile: { select: { displayName: true, bio: true, pronouns: true, photoKey: true, photoTint: true, ...profileDetailsSelect } },
        privacy: {
          select: {
            discoverable: true,
            locationSharing: true,
            showAge: true,
            showDistance: true,
            showOnlineStatus: true,
            showReadReceipts: true,
            shareVisits: true,
            whoCanMessage: true,
          },
        },
        location: { select: { updatedAt: true } },
        photos: { orderBy: { position: 'asc' }, select: { id: true, storageKey: true } },
        privatePhotos: { orderBy: { position: 'asc' }, select: { id: true, storageKey: true, createdAt: true } },
        interests: { select: { interest: { select: { label: true, emoji: true } } } },
        deviceTokens: { orderBy: { lastSeenAt: 'desc' }, select: { platform: true, createdAt: true, lastSeenAt: true } },
        _count: {
          select: {
            followers: true,
            following: true,
            moments: true,
            memberships: true,
            messages: true,
            reportsAgainst: true,
            reportsMade: true,
            blocking: true,
            blockedBy: true,
            albumViewers: { where: { status: 'GRANTED' } },
          },
        },
      },
    });
    if (!user) throw ApiError.notFound('user_not_found', 'User not found');
    await this.audit.record(adminId, 'VIEW_USER', userId);

    const now = new Date();
    const [activeSessions, moments, reportsAgainst, reportsMade, audit] = await Promise.all([
      this.activeSessions(userId, now),
      this.prisma.moment.findMany({
        where: { authorId: userId },
        orderBy: { id: 'desc' },
        take: 20,
        select: {
          id: true,
          body: true,
          createdAt: true,
          photos: { orderBy: { position: 'asc' }, select: { storageKey: true } },
          _count: { select: { likes: true, comments: true } },
        },
      }),
      this.reports({ reportedId: userId }),
      this.reports({ reporterId: userId }),
      this.audit.list({ targetUserId: userId, limit: 20 }),
    ]);
    const url = (key: string) => this.storage.shortUrl(key);

    return {
      account: {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
        suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
        emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
        verifiedAt: user.verifiedAt?.toISOString() ?? null,
        dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) ?? null,
        age: user.dateOfBirth ? ageOn(user.dateOfBirth) : null,
        ageVerification: user.ageVerification,
        termsAcceptedAt: user.termsAcceptedAt?.toISOString() ?? null,
        termsVersion: user.termsVersion,
        onboardedAt: user.onboardedAt?.toISOString() ?? null,
        lastActiveAt: user.lastActiveAt.toISOString(),
        createdAt: user.createdAt.toISOString(),
        activeSessions,
        devices: user.deviceTokens.map((d) => ({ platform: d.platform, createdAt: d.createdAt.toISOString(), lastSeenAt: d.lastSeenAt.toISOString() })),
      },
      profile: user.profile
        ? {
            displayName: user.profile.displayName,
            bio: user.profile.bio,
            pronouns: user.profile.pronouns,
            photoUrl: user.profile.photoKey ? await url(user.profile.photoKey) : null,
            photoTint: user.profile.photoTint,
            details: toProfileDetails(user.profile),
            interests: user.interests.map(({ interest }) => `${interest.emoji} ${interest.label}`),
          }
        : null,
      photos: await Promise.all(user.photos.map(async (p) => ({ id: p.id, url: await url(p.storageKey) }))),
      privatePhotos: await Promise.all(user.privatePhotos.map(async (p) => ({ id: p.id, url: await url(p.storageKey), createdAt: p.createdAt.toISOString() }))),
      moments: await Promise.all(
        moments.map(async (m) => ({
          id: m.id,
          body: m.body,
          createdAt: m.createdAt.toISOString(),
          photos: await Promise.all(m.photos.map((p) => url(p.storageKey))),
          likes: m._count.likes,
          comments: m._count.comments,
        })),
      ),
      privacy: user.privacy,
      // Never coordinates: only whether sharing is on and how fresh the last position is.
      location: { sharing: user.privacy?.locationSharing ?? false, updatedAt: user.location?.updatedAt.toISOString() ?? null },
      counts: {
        followers: user._count.followers,
        following: user._count.following,
        moments: user._count.moments,
        conversations: user._count.memberships,
        messagesSent: user._count.messages,
        reportsAgainst: user._count.reportsAgainst,
        reportsMade: user._count.reportsMade,
        blocked: user._count.blocking,
        blockedBy: user._count.blockedBy,
        privateAlbumViewers: user._count.albumViewers,
      },
      reportsAgainst,
      reportsMade,
      audit: audit.items,
    };
  }

  /** Everyone the member has a conversation with. Logged as VIEW_CONVERSATIONS. */
  async conversations(adminId: string, userId: string) {
    const exists = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!exists) throw ApiError.notFound('user_not_found', 'User not found');
    await this.audit.record(adminId, 'VIEW_CONVERSATIONS', userId);
    const rows = await this.prisma.conversation.findMany({
      where: { members: { some: { userId } }, messages: { some: {} } },
      orderBy: { lastMessageAt: 'desc' },
      take: 200,
      select: {
        id: true,
        lastMessageAt: true,
        createdAt: true,
        _count: { select: { messages: true } },
        members: {
          where: { userId: { not: userId } },
          select: { user: { select: { id: true, email: true, status: true, profile: { select: { displayName: true } } } } },
        },
      },
    });
    return rows.map((row) => {
      const partner = row.members[0]?.user;
      return {
        id: row.id,
        messages: row._count.messages,
        lastMessageAt: row.lastMessageAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        partner: partner
          ? { id: partner.id, email: partner.email, status: partner.status, displayName: partner.profile?.displayName ?? null }
          : null,
      };
    });
  }

  /**
   * A conversation's messages, newest first, images included (flash photos too, while their file
   * still exists: it is deleted once opened). Logged as VIEW_CONVERSATION for both members.
   */
  async messages(adminId: string, conversationId: string, before: string | undefined, limit: number) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { members: { select: { user: { select: { id: true, email: true, profile: { select: { displayName: true } } } } } } },
    });
    if (!conversation) throw ApiError.notFound('conversation_not_found', 'Conversation not found');
    const members = conversation.members.map((m) => ({ id: m.user.id, email: m.user.email, displayName: m.user.profile?.displayName ?? null }));
    await Promise.all(members.map((m) => this.audit.record(adminId, 'VIEW_CONVERSATION', m.id, { conversationId })));

    const rows = await this.prisma.message.findMany({
      where: { conversationId, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: { attachments: { select: { storageKey: true, width: true, height: true } } },
    });
    const page = rows.slice(0, limit);
    return {
      members,
      items: await Promise.all(
        page.map(async (row) => {
          const attachment = row.attachments[0];
          const fileGone = row.viewOnce && row.openedAt !== null;
          return {
            id: row.id,
            senderId: row.senderId,
            kind: row.kind,
            body: row.body,
            viewOnce: row.viewOnce,
            openedAt: row.openedAt?.toISOString() ?? null,
            createdAt: row.createdAt.toISOString(),
            image:
              attachment && !fileGone
                ? { url: await this.storage.shortUrl(attachment.storageKey), width: attachment.width, height: attachment.height }
                : null,
          };
        }),
      ),
      nextCursor: rows.length > limit ? page[page.length - 1]!.id : null,
    };
  }

  /** Takes down one photo or moment that breaks the rules. Logged as REMOVE_MEDIA. */
  async removeMedia(adminId: string, userId: string, kind: MediaKind, mediaId: string, reason: string) {
    let keys: (string | null)[] = [];
    switch (kind) {
      case 'profile-photo': {
        const profile = await this.prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true } });
        if (!profile?.photoKey) throw ApiError.notFound('photo_not_found', 'Photo not found');
        await this.prisma.userProfile.update({ where: { userId }, data: { photoKey: null, photoTint: null } });
        keys = [profile.photoKey];
        break;
      }
      case 'photo': {
        const photo = await this.prisma.userPhoto.findFirst({ where: { id: mediaId, userId }, select: { storageKey: true } });
        if (!photo) throw ApiError.notFound('photo_not_found', 'Photo not found');
        await this.prisma.userPhoto.delete({ where: { id: mediaId } });
        keys = [photo.storageKey];
        break;
      }
      case 'private-photo': {
        const photo = await this.prisma.privatePhoto.findFirst({ where: { id: mediaId, userId }, select: { storageKey: true } });
        if (!photo) throw ApiError.notFound('photo_not_found', 'Photo not found');
        await this.prisma.privatePhoto.delete({ where: { id: mediaId } });
        keys = [photo.storageKey];
        break;
      }
      case 'moment': {
        const moment = await this.prisma.moment.findFirst({
          where: { id: mediaId, authorId: userId },
          select: { photos: { select: { storageKey: true } } },
        });
        if (!moment) throw ApiError.notFound('moment_not_found', 'Moment not found');
        await this.prisma.moment.delete({ where: { id: mediaId } });
        keys = moment.photos.map((p) => p.storageKey);
        break;
      }
    }
    await this.audit.record(adminId, 'REMOVE_MEDIA', userId, { kind, mediaId, reason });
    await Promise.all(keys.map((key) => this.storage.delete(key)));
  }

  /** Unused, unexpired refresh tokens whose family was not revoked (sign-out, suspension, ban). */
  private async activeSessions(userId: string, now: Date): Promise<number> {
    const revoked = await this.prisma.revokedSessionFamily.findMany({ where: { userId }, select: { familyId: true } });
    return this.prisma.userSession.count({
      where: { userId, usedAt: null, expiresAt: { gt: now }, familyId: { notIn: revoked.map((r) => r.familyId) } },
    });
  }

  private async reports(where: { reportedId: string } | { reporterId: string }) {
    const rows = await this.prisma.userReport.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        reason: true,
        details: true,
        status: true,
        messageId: true,
        momentId: true,
        resolutionNote: true,
        createdAt: true,
        reporter: { select: { id: true, email: true, profile: { select: { displayName: true } } } },
        reported: { select: { id: true, email: true, profile: { select: { displayName: true } } } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      reason: row.reason,
      details: row.details,
      status: row.status,
      messageId: row.messageId,
      momentId: row.momentId,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt.toISOString(),
      reporter: { id: row.reporter.id, email: row.reporter.email, displayName: row.reporter.profile?.displayName ?? null },
      reported: { id: row.reported.id, email: row.reported.email, displayName: row.reported.profile?.displayName ?? null },
    }));
  }
}
