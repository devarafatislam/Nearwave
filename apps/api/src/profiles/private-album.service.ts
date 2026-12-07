import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { ImageProcessor } from '../uploads/image-processor.service.js';
import { RelationsService } from '../privacy/relations.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { UserPresenter, presentableUserSelect, toPresentable } from '../privacy/user-presenter.service.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';
import { ApiError } from '../common/errors.js';

export const MAX_PRIVATE_PHOTOS = 12;
/** After a decline (or a revoked access) the same member must wait this long before asking again. */
export const ALBUM_REQUEST_COOLDOWN_MS = 7 * 24 * 3600 * 1000;

/** What a member sees of someone else's private album: never more than their access allows. */
export type AlbumAccess = 'none' | 'pending' | 'granted';

export interface PrivatePhotoDto {
  id: string;
  /** Short-lived signed link. Null unless the viewer is the owner or has been granted access. */
  url: string | null;
  /** A few blurred pixels (data URI): what everyone without access sees. */
  preview: string;
  tint: string | null;
  width: number;
  height: number;
}

const photoSelect = { id: true, storageKey: true, preview: true, tint: true, width: true, height: true } as const;

/**
 * The private album (like a locked album on other community apps): up to 12 photos, shown to
 * others as blurred previews until the owner grants them access, on request or on their own
 * initiative. Every rule is checked here, so a client can never fetch more than it is allowed:
 * without access the response simply contains no URL, and with access the URLs expire within
 * minutes, so revoking access or blocking someone takes effect quickly.
 */
@Injectable()
export class PrivateAlbumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly images: ImageProcessor,
    private readonly relations: RelationsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeService,
    private readonly presence: PresenceService,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
  ) {}

  // ─── The owner's album ────────────────────────────────────────────────────

  async mine(userId: string): Promise<PrivatePhotoDto[]> {
    const rows = await this.prisma.privatePhoto.findMany({ where: { userId }, orderBy: { position: 'asc' }, select: photoSelect });
    return Promise.all(rows.map(async (row) => this.present(row, true)));
  }

  async add(userId: string, file: Buffer | undefined): Promise<PrivatePhotoDto[]> {
    if (!file) throw ApiError.badRequest('image_missing', 'Attach an image in the "file" field');
    await this.entitlements.require(userId, 'private_album');
    const taken = await this.prisma.privatePhoto.aggregate({ where: { userId }, _count: true, _max: { position: true } });
    if (taken._count >= MAX_PRIVATE_PHOTOS) {
      throw ApiError.conflict('photo_limit', `Your private album holds up to ${MAX_PRIVATE_PHOTOS} photos`);
    }

    // Same processing as every upload: decoded, re-encoded to WebP, all metadata (GPS included) removed.
    const image = await this.images.process(file, 'chat');
    const preview = await this.images.preview(image.data);
    const key = `private/${userId}/${randomUUID()}.webp`;
    await this.storage.put(key, image.data, image.mimeType);
    try {
      await this.prisma.privatePhoto.create({
        data: { userId, storageKey: key, preview, tint: image.tint, width: image.width, height: image.height, position: (taken._max.position ?? 0) + 1 },
      });
    } catch (error) {
      await this.storage.delete(key);
      throw error;
    }
    return this.mine(userId);
  }

  async remove(userId: string, photoId: string): Promise<PrivatePhotoDto[]> {
    const photo = await this.prisma.privatePhoto.findFirst({ where: { id: photoId, userId }, select: { storageKey: true } });
    if (!photo) throw ApiError.notFound('photo_not_found', 'Photo not found');
    await this.prisma.privatePhoto.delete({ where: { id: photoId } });
    await this.storage.delete(photo.storageKey);
    return this.mine(userId);
  }

  /** `ids` must list every photo of the album exactly once, in the new order. */
  async reorder(userId: string, ids: string[]): Promise<PrivatePhotoDto[]> {
    const current = await this.prisma.privatePhoto.findMany({ where: { userId }, select: { id: true } });
    const known = new Set(current.map((row) => row.id));
    if (ids.length !== known.size || new Set(ids).size !== ids.length || ids.some((id) => !known.has(id))) {
      throw ApiError.badRequest('order_invalid', 'List every photo of your private album exactly once');
    }
    await this.prisma.$transaction(ids.map((id, index) => this.prisma.privatePhoto.update({ where: { id }, data: { position: index + 1 } })));
    return this.mine(userId);
  }

  /** Who asked to see the album, and who can see it now. */
  async viewers(ownerId: string) {
    const rows = await this.prisma.privateAlbumAccess.findMany({
      where: {
        ownerId,
        status: { in: ['PENDING', 'GRANTED'] },
        viewer: { status: 'ACTIVE', onboardedAt: { not: null }, profile: { isNot: null } },
      },
      orderBy: { requestedAt: 'desc' },
      take: 500,
      select: { status: true, requestedAt: true, respondedAt: true, viewer: { select: presentableUserSelect } },
    });
    const online = await this.presence.onlineAmong(rows.map((row) => row.viewer.id));
    const present = (row: (typeof rows)[number]) =>
      this.presenter.card(toPresentable(row.viewer), online.has(row.viewer.id)).then((user) => ({
        user,
        requestedAt: row.requestedAt.toISOString(),
        grantedAt: row.status === 'GRANTED' ? (row.respondedAt ?? row.requestedAt).toISOString() : null,
      }));
    return {
      requests: await Promise.all(rows.filter((row) => row.status === 'PENDING').map(present)),
      granted: await Promise.all(rows.filter((row) => row.status === 'GRANTED').map(present)),
    };
  }

  /** Approves a request, or shares the album with someone who never asked. */
  async grant(ownerId: string, viewerId: string): Promise<{ access: AlbumAccess }> {
    if (ownerId === viewerId) throw ApiError.badRequest('cannot_share_self', 'This is your own album');
    const viewer = await this.prisma.user.findFirst({
      where: { id: viewerId, status: 'ACTIVE', onboardedAt: { not: null } },
      select: { id: true },
    });
    if (!viewer || (await this.relations.isBlockedEitherWay(ownerId, viewerId))) {
      throw ApiError.notFound('user_not_found', 'User not found');
    }
    const before = await this.prisma.privateAlbumAccess.findUnique({
      where: { ownerId_viewerId: { ownerId, viewerId } },
      select: { status: true },
    });
    const now = new Date();
    await this.prisma.privateAlbumAccess.upsert({
      where: { ownerId_viewerId: { ownerId, viewerId } },
      create: { ownerId, viewerId, status: 'GRANTED', requestedAt: now, respondedAt: now },
      update: { status: 'GRANTED', respondedAt: now },
    });
    if (before?.status !== 'GRANTED') {
      this.realtime.toUser(viewerId, 'album:access', { ownerId, access: 'granted' });
      const owner = await this.prisma.userProfile.findUnique({ where: { userId: ownerId }, select: { displayName: true } });
      await this.notifications.notify({
        userId: viewerId,
        type: 'ALBUM_ACCESS_GRANTED',
        actorId: ownerId,
        data: { userId: ownerId },
        push: { title: 'Private photos unlocked', body: `${owner?.displayName ?? 'Someone'} shared their private photos with you` },
      });
    }
    return { access: 'granted' };
  }

  /** Declines a request or takes access back. Quiet: the other person is not notified. */
  async revoke(ownerId: string, viewerId: string): Promise<void> {
    const { count } = await this.prisma.privateAlbumAccess.updateMany({
      where: { ownerId, viewerId, status: { in: ['PENDING', 'GRANTED'] } },
      data: { status: 'DECLINED', respondedAt: new Date() },
    });
    if (count > 0) this.realtime.toUser(viewerId, 'album:access', { ownerId, access: 'none' });
  }

  // ─── Someone else's album ─────────────────────────────────────────────────

  async request(viewerId: string, ownerId: string): Promise<{ access: AlbumAccess }> {
    if (viewerId === ownerId) throw ApiError.badRequest('cannot_request_self', 'This is your own album');
    if (!(await this.relations.canView(viewerId, ownerId))) throw ApiError.notFound('user_not_found', 'User not found');
    const count = await this.prisma.privatePhoto.count({ where: { userId: ownerId } });
    if (count === 0) throw ApiError.notFound('album_empty', 'There are no private photos to see');

    const existing = await this.prisma.privateAlbumAccess.findUnique({
      where: { ownerId_viewerId: { ownerId, viewerId } },
      select: { status: true, respondedAt: true },
    });
    if (existing?.status === 'GRANTED') return { access: 'granted' };
    if (existing?.status === 'PENDING') return { access: 'pending' };
    if (existing?.status === 'DECLINED' && existing.respondedAt && existing.respondedAt.getTime() > Date.now() - ALBUM_REQUEST_COOLDOWN_MS) {
      throw ApiError.forbidden('album_request_cooldown', 'You can ask again in a few days');
    }

    const now = new Date();
    await this.prisma.privateAlbumAccess.upsert({
      where: { ownerId_viewerId: { ownerId, viewerId } },
      create: { ownerId, viewerId, status: 'PENDING', requestedAt: now },
      update: { status: 'PENDING', requestedAt: now, respondedAt: null },
    });
    this.realtime.toUser(ownerId, 'album:request', { fromUserId: viewerId });
    const viewer = await this.prisma.userProfile.findUnique({ where: { userId: viewerId }, select: { displayName: true } });
    await this.notifications.notify({
      userId: ownerId,
      type: 'ALBUM_ACCESS_REQUEST',
      actorId: viewerId,
      data: { userId: viewerId },
      push: { title: 'Private photos', body: `${viewer?.displayName ?? 'Someone'} wants to see your private photos` },
    });
    return { access: 'pending' };
  }

  /** The album as `viewerId` may see it: blurred previews, plus URLs only with access. */
  async view(viewerId: string, ownerId: string) {
    if (!(await this.relations.canView(viewerId, ownerId))) throw ApiError.notFound('user_not_found', 'User not found');
    const [rows, access] = await Promise.all([
      this.prisma.privatePhoto.findMany({ where: { userId: ownerId }, orderBy: { position: 'asc' }, select: photoSelect }),
      this.accessOf(viewerId, ownerId),
    ]);
    return {
      count: rows.length,
      access,
      photos: await Promise.all(rows.map((row) => this.present(row, access === 'granted'))),
    };
  }

  /** For the profile screen: how many photos, their blurred previews and the viewer's access. */
  async summary(viewerId: string, ownerId: string): Promise<{ count: number; access: AlbumAccess; previews: string[] }> {
    const [rows, access] = await Promise.all([
      this.prisma.privatePhoto.findMany({ where: { userId: ownerId }, orderBy: { position: 'asc' }, select: { preview: true } }),
      this.accessOf(viewerId, ownerId),
    ]);
    return { count: rows.length, access, previews: rows.map((row) => row.preview) };
  }

  private async accessOf(viewerId: string, ownerId: string): Promise<AlbumAccess> {
    if (viewerId === ownerId) return 'granted';
    const row = await this.prisma.privateAlbumAccess.findUnique({
      where: { ownerId_viewerId: { ownerId, viewerId } },
      select: { status: true },
    });
    return row?.status === 'GRANTED' ? 'granted' : row?.status === 'PENDING' ? 'pending' : 'none';
  }

  private async present(row: { id: string; storageKey: string; preview: string; tint: string | null; width: number; height: number }, withUrl: boolean): Promise<PrivatePhotoDto> {
    return {
      id: row.id,
      url: withUrl ? await this.storage.shortUrl(row.storageKey) : null,
      preview: row.preview,
      tint: row.tint,
      width: row.width,
      height: row.height,
    };
  }
}
