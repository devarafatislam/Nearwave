import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { ImageProcessor } from '../uploads/image-processor.service.js';
import { RelationsService } from '../privacy/relations.service.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { UserPresenter, presentableUserSelect, toPresentable, type PublicUserCard } from '../privacy/user-presenter.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { DiscoveryRepository } from '../discovery/discovery.repository.js';
import { isUniqueViolation } from '../prisma/prisma.module.js';
import { ApiError } from '../common/errors.js';
import type { Prisma } from '../generated/prisma/client.js';

/** The "Nearby" feed covers the same area as Discover. */
export const FEED_RADIUS_KM = 50;
export const MAX_MOMENT_PHOTOS = 4;
export type FeedScope = 'nearby' | 'following';

export interface MomentView {
  id: string;
  body: string;
  createdAt: string;
  photos: { url: string | null; width: number; height: number; tint: string | null }[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  mine: boolean;
  author: PublicUserCard;
}

export interface CommentView {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  /** The comment's author or the moment's author may delete it. */
  canDelete: boolean;
  author: PublicUserCard;
}

const activeOnboarded = { status: 'ACTIVE' as const, onboardedAt: { not: null } };

/** Neither side has blocked the other. */
function notBlockedWith(viewerId: string) {
  return { blocking: { none: { blockedId: viewerId } }, blockedBy: { none: { blockerId: viewerId } } };
}

function momentInclude(viewerId: string) {
  return {
    photos: { orderBy: { position: 'asc' as const }, select: { storageKey: true, width: true, height: true, tint: true } },
    author: { select: presentableUserSelect },
    likes: { where: { userId: viewerId }, select: { userId: true } },
    _count: { select: { likes: true, comments: { where: { author: notBlockedWith(viewerId) } } } },
  } satisfies Prisma.MomentInclude;
}

type MomentRow = Prisma.MomentGetPayload<{ include: ReturnType<typeof momentInclude> }>;

/**
 * Moments: short posts with up to four photos, shown to people nearby and to followers.
 * Every read applies the same visibility rules as profiles (blocks both ways, suspended or hidden
 * authors), and every photo goes through the same EXIF-stripping re-encode as profile photos.
 */
@Injectable()
export class MomentsService {
  private readonly logger = new Logger(MomentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly images: ImageProcessor,
    private readonly relations: RelationsService,
    private readonly privacy: PrivacyService,
    private readonly presenter: UserPresenter,
    private readonly presence: PresenceService,
    private readonly notifications: NotificationsService,
    private readonly discovery: DiscoveryRepository,
  ) {}

  // ─── Reading ──────────────────────────────────────────────────────────────

  async feed(viewerId: string, scope: FeedScope, before: string | undefined, limit: number) {
    let rows: MomentRow[];
    if (scope === 'nearby') {
      const prefs = await this.privacy.get(viewerId);
      if (!prefs.locationSharing || !(await this.discovery.hasLocation(viewerId))) {
        throw ApiError.conflict('location_required', 'Turn on location sharing to see moments nearby');
      }
      const ids = await this.discovery.nearbyMomentIds(viewerId, FEED_RADIUS_KM, before, limit + 1);
      const found = await this.prisma.moment.findMany({ where: { id: { in: ids } }, include: momentInclude(viewerId) });
      const byId = new Map(found.map((row) => [row.id, row]));
      rows = ids.map((id) => byId.get(id)).filter((row): row is MomentRow => row !== undefined);
    } else {
      rows = await this.prisma.moment.findMany({
        where: {
          ...(before ? { id: { lt: before } } : {}),
          OR: [
            { authorId: viewerId },
            { author: { ...activeOnboarded, ...notBlockedWith(viewerId), followers: { some: { followerId: viewerId } } } },
          ],
        },
        orderBy: { id: 'desc' },
        take: limit + 1,
        include: momentInclude(viewerId),
      });
    }
    return this.page(viewerId, rows, limit);
  }

  /** One member's moments (their profile tab). Same visibility as their profile. */
  async byUser(viewerId: string, authorId: string, before: string | undefined, limit: number) {
    if (!(await this.relations.canView(viewerId, authorId))) throw ApiError.notFound('user_not_found', 'User not found');
    const rows = await this.prisma.moment.findMany({
      where: { authorId, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: momentInclude(viewerId),
    });
    return this.page(viewerId, rows, limit);
  }

  async get(viewerId: string, momentId: string): Promise<MomentView> {
    const row = await this.visibleMoment(viewerId, momentId);
    const [view] = await this.present(viewerId, [row]);
    return view!;
  }

  // ─── Writing ──────────────────────────────────────────────────────────────

  async create(authorId: string, body: string, files: Buffer[]): Promise<MomentView> {
    const text = body.trim();
    if (!text && files.length === 0) throw ApiError.badRequest('moment_empty', 'Write something or add a photo');
    if (files.length > MAX_MOMENT_PHOTOS) throw ApiError.badRequest('too_many_photos', `Add up to ${MAX_MOMENT_PHOTOS} photos`);

    // Decode and re-encode every image first: nothing is stored unless all of them are valid.
    const processed = await Promise.all(files.map((file) => this.images.process(file, 'chat')));
    const moment = await this.prisma.moment.create({ data: { authorId, body: text }, select: { id: true } });
    const keys: string[] = [];
    try {
      for (const [position, image] of processed.entries()) {
        const key = `moments/${moment.id}/${randomUUID()}.webp`;
        await this.storage.put(key, image.data, image.mimeType);
        keys.push(key);
        await this.prisma.momentPhoto.create({
          data: { momentId: moment.id, storageKey: key, width: image.width, height: image.height, tint: image.tint, position },
        });
      }
    } catch (error) {
      await this.prisma.moment.delete({ where: { id: moment.id } }).catch(() => undefined);
      await Promise.all(keys.map((key) => this.storage.delete(key)));
      throw error;
    }
    return this.get(authorId, moment.id);
  }

  /** Authors delete their own moments; moderators can delete any. */
  async remove(userId: string, momentId: string, asAdmin = false) {
    const moment = await this.prisma.moment.findUnique({
      where: { id: momentId },
      select: { authorId: true, photos: { select: { storageKey: true } } },
    });
    if (!moment || (!asAdmin && moment.authorId !== userId)) throw ApiError.notFound('moment_not_found', 'Moment not found');
    await this.prisma.moment.delete({ where: { id: momentId } });
    await Promise.all(moment.photos.map((photo) => this.storage.delete(photo.storageKey)));
    if (asAdmin) this.logger.log(`Moment ${momentId} removed by moderator ${userId}`);
  }

  async like(userId: string, momentId: string) {
    const moment = await this.visibleMoment(userId, momentId);
    const created = await this.prisma.momentLike
      .create({ data: { momentId, userId } })
      .then(() => true)
      .catch((error: unknown) => {
        if (isUniqueViolation(error)) return false;
        throw error;
      });
    if (created && moment.authorId !== userId) {
      await this.notifications.notify({ userId: moment.authorId, type: 'MOMENT_LIKE', actorId: userId, data: { momentId } });
    }
    return { liked: true, likeCount: await this.prisma.momentLike.count({ where: { momentId } }) };
  }

  async unlike(userId: string, momentId: string) {
    await this.visibleMoment(userId, momentId);
    await this.prisma.momentLike.deleteMany({ where: { momentId, userId } });
    return { liked: false, likeCount: await this.prisma.momentLike.count({ where: { momentId } }) };
  }

  // ─── Comments ─────────────────────────────────────────────────────────────

  /** Newest first; comments by anyone blocked either way are left out. */
  async comments(viewerId: string, momentId: string, before: string | undefined, limit: number) {
    const moment = await this.visibleMoment(viewerId, momentId);
    const rows = await this.prisma.momentComment.findMany({
      where: { momentId, author: { ...activeOnboarded, ...notBlockedWith(viewerId) }, ...(before ? { id: { lt: before } } : {}) },
      orderBy: { id: 'desc' },
      take: limit + 1,
      select: { id: true, body: true, createdAt: true, authorId: true, author: { select: presentableUserSelect } },
    });
    const page = rows.slice(0, limit);
    const online = await this.presence.onlineAmong(page.map((row) => row.authorId));
    const items: CommentView[] = await Promise.all(
      page.map(async (row) => ({
        id: row.id,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
        mine: row.authorId === viewerId,
        canDelete: row.authorId === viewerId || moment.authorId === viewerId,
        author: await this.presenter.card(toPresentable(row.author), online.has(row.authorId)),
      })),
    );
    return { items, nextCursor: rows.length > limit ? (page[page.length - 1]?.id ?? null) : null };
  }

  async addComment(userId: string, momentId: string, body: string): Promise<CommentView> {
    const moment = await this.visibleMoment(userId, momentId);
    const row = await this.prisma.momentComment.create({
      data: { momentId, authorId: userId, body },
      select: { id: true, body: true, createdAt: true, author: { select: presentableUserSelect } },
    });
    if (moment.authorId !== userId) {
      await this.notifications.notify({
        userId: moment.authorId,
        type: 'MOMENT_COMMENT',
        actorId: userId,
        data: { momentId },
        push: { title: 'New comment', body: `${row.author.profile?.displayName ?? 'Someone'} commented on your moment` },
      });
    }
    return {
      id: row.id,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      mine: true,
      canDelete: true,
      author: await this.presenter.card(toPresentable(row.author), true),
    };
  }

  async deleteComment(userId: string, momentId: string, commentId: string) {
    const comment = await this.prisma.momentComment.findFirst({
      where: { id: commentId, momentId },
      select: { authorId: true, moment: { select: { authorId: true } } },
    });
    if (!comment || (comment.authorId !== userId && comment.moment.authorId !== userId)) {
      throw ApiError.notFound('comment_not_found', 'Comment not found');
    }
    await this.prisma.momentComment.delete({ where: { id: commentId } });
  }

  // ─── Moderation ───────────────────────────────────────────────────────────

  async adminGet(momentId: string) {
    const moment = await this.prisma.moment.findUnique({
      where: { id: momentId },
      select: { id: true, authorId: true, body: true, createdAt: true, photos: { orderBy: { position: 'asc' }, select: { storageKey: true } } },
    });
    if (!moment) throw ApiError.notFound('moment_not_found', 'Moment not found');
    return { ...moment, photos: await Promise.all(moment.photos.map((p) => this.storage.url(p.storageKey))) };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /** Loads a moment the viewer may see, or answers 404 (never revealing that it exists). */
  private async visibleMoment(viewerId: string, momentId: string): Promise<MomentRow> {
    const row = await this.prisma.moment.findUnique({ where: { id: momentId }, include: momentInclude(viewerId) });
    if (!row || !(await this.relations.canView(viewerId, row.authorId))) {
      throw ApiError.notFound('moment_not_found', 'Moment not found');
    }
    return row;
  }

  private async page(viewerId: string, rows: MomentRow[], limit: number) {
    const page = rows.slice(0, limit);
    return {
      items: await this.present(viewerId, page),
      nextCursor: rows.length > limit ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  private async present(viewerId: string, rows: MomentRow[]): Promise<MomentView[]> {
    const authorIds = [...new Set(rows.map((row) => row.authorId))];
    const [online, distances] = await Promise.all([
      this.presence.onlineAmong(authorIds),
      this.discovery.distancesFrom(viewerId, authorIds.filter((id) => id !== viewerId)),
    ]);
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        body: row.body,
        createdAt: row.createdAt.toISOString(),
        photos: await Promise.all(
          row.photos.map(async (photo) => ({ url: await this.storage.url(photo.storageKey), width: photo.width, height: photo.height, tint: photo.tint })),
        ),
        likeCount: row._count.likes,
        commentCount: row._count.comments,
        likedByMe: row.likes.length > 0,
        mine: row.authorId === viewerId,
        author: await this.presenter.card(toPresentable(row.author, distances.get(row.authorId) ?? null), online.has(row.authorId)),
      })),
    );
  }
}
