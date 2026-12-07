import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { ImageProcessor } from '../uploads/image-processor.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { RelationsService } from '../privacy/relations.service.js';
import { DiscoveryRepository } from '../discovery/discovery.repository.js';
import { UserPresenter, presentableUserSelect, toPresentable } from '../privacy/user-presenter.service.js';
import { policyAllowsNewChat } from '../messaging/message-policy.js';
import { PrivateAlbumService } from './private-album.service.js';
import { pairKey } from '../common/pair-key.js';
import { ApiError } from '../common/errors.js';
import { profileDetailsSelect, toProfileDetails, type ProfileDetailsInput } from '../common/profile-details.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';

export interface ProfileInput extends ProfileDetailsInput {
  displayName: string;
  bio: string;
  pronouns?: string | null;
  interestIds: number[];
}

/** Extra photos besides the main one (slots 1-5). */
export const MAX_EXTRA_PHOTOS = 5;

export interface AlbumPhoto {
  /** "main" for the main photo, otherwise the user_photos id. */
  id: string;
  url: string | null;
  tint: string | null;
  isMain: boolean;
}

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly images: ImageProcessor,
    private readonly presence: PresenceService,
    private readonly relations: RelationsService,
    private readonly discovery: DiscoveryRepository,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
    private readonly privateAlbum: PrivateAlbumService,
  ) {}

  listInterests() {
    return this.prisma.interest.findMany({ orderBy: { label: 'asc' }, select: { id: true, slug: true, label: true, emoji: true } });
  }

  async upsertProfile(userId: string, input: ProfileInput) {
    const interestIds = [...new Set(input.interestIds)];
    if (interestIds.length > 0) {
      const known = await this.prisma.interest.count({ where: { id: { in: interestIds } } });
      if (known !== interestIds.length) throw ApiError.badRequest('interest_unknown', 'Unknown interest');
    }
    // Details left out of the request keep their current value; null clears one.
    const fields = {
      displayName: input.displayName,
      bio: input.bio,
      pronouns: input.pronouns ?? null,
      genderIdentity: input.genderIdentity,
      orientation: input.orientation,
      position: input.position,
      bodyType: input.bodyType,
      relationshipStatus: input.relationshipStatus,
      lookingFor: input.lookingFor,
      heightCm: input.heightCm,
      weightKg: input.weightKg,
    };
    await this.prisma.$transaction([
      this.prisma.userProfile.upsert({ where: { userId }, create: { userId, ...fields }, update: fields }),
      this.prisma.userInterest.deleteMany({ where: { userId } }),
      this.prisma.userInterest.createMany({ data: interestIds.map((interestId) => ({ userId, interestId })) }),
    ]);
  }

  async setPhoto(userId: string, file: Buffer | undefined) {
    if (!file) throw ApiError.badRequest('image_missing', 'Attach an image in the "file" field');
    const profile = await this.prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true } });
    if (!profile) throw ApiError.badRequest('profile_missing', 'Create your profile before adding a photo');

    const image = await this.images.process(file, 'avatar');
    const key = `avatars/${userId}/${randomUUID()}.webp`;
    await this.storage.put(key, image.data, image.mimeType);
    await this.prisma.userProfile.update({ where: { userId }, data: { photoKey: key, photoTint: image.tint } });
    await this.storage.delete(profile.photoKey);
    return { photoUrl: await this.storage.url(key), photoTint: image.tint };
  }

  /** The main photo followed by the extra photos, in order. */
  async album(userId: string): Promise<AlbumPhoto[]> {
    const [profile, extras] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true, photoTint: true } }),
      this.prisma.userPhoto.findMany({ where: { userId }, orderBy: { position: 'asc' }, select: { id: true, storageKey: true, tint: true } }),
    ]);
    const main: AlbumPhoto[] = profile?.photoKey
      ? [{ id: 'main', url: await this.storage.url(profile.photoKey), tint: profile.photoTint, isMain: true }]
      : [];
    const rest = await Promise.all(extras.map(async (p) => ({ id: p.id, url: await this.storage.url(p.storageKey), tint: p.tint, isMain: false })));
    return [...main, ...rest];
  }

  async addPhoto(userId: string, file: Buffer | undefined) {
    if (!file) throw ApiError.badRequest('image_missing', 'Attach an image in the "file" field');
    await this.entitlements.require(userId, 'extra_photos');
    const profile = await this.prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true } });
    if (!profile?.photoKey) throw ApiError.badRequest('main_photo_missing', 'Add a main photo first');
    const taken = await this.prisma.userPhoto.findMany({ where: { userId }, select: { position: true } });
    if (taken.length >= MAX_EXTRA_PHOTOS) throw ApiError.conflict('photo_limit', `You can add up to ${MAX_EXTRA_PHOTOS + 1} photos`);
    const used = new Set(taken.map((p) => p.position));
    const position = [1, 2, 3, 4, 5].find((slot) => !used.has(slot)) ?? taken.length + 1;

    const image = await this.images.process(file, 'avatar');
    const key = `avatars/${userId}/${randomUUID()}.webp`;
    await this.storage.put(key, image.data, image.mimeType);
    await this.prisma.userPhoto.create({
      data: { userId, storageKey: key, tint: image.tint, width: image.width, height: image.height, position },
    });
    return this.album(userId);
  }

  async deletePhoto(userId: string, photoId: string) {
    const photo = await this.prisma.userPhoto.findFirst({ where: { id: photoId, userId }, select: { storageKey: true } });
    if (!photo) throw ApiError.notFound('photo_not_found', 'Photo not found');
    await this.prisma.userPhoto.delete({ where: { id: photoId } });
    await this.storage.delete(photo.storageKey);
    return this.album(userId);
  }

  /** Swaps an extra photo with the main one. */
  async makeMain(userId: string, photoId: string) {
    await this.prisma.$transaction(async (tx) => {
      const [photo, profile] = await Promise.all([
        tx.userPhoto.findFirst({ where: { id: photoId, userId } }),
        tx.userProfile.findUnique({ where: { userId }, select: { photoKey: true, photoTint: true } }),
      ]);
      if (!photo || !profile?.photoKey) throw ApiError.notFound('photo_not_found', 'Photo not found');
      await tx.userProfile.update({ where: { userId }, data: { photoKey: photo.storageKey, photoTint: photo.tint } });
      await tx.userPhoto.update({ where: { id: photoId }, data: { storageKey: profile.photoKey, tint: profile.photoTint } });
    });
    return this.album(userId);
  }

  /**
   * A full profile as `viewerId` may see it. Returns 404 (not 403) whenever the viewer is not allowed
   * to see the user, so the response never confirms that a hidden or blocking account exists.
   */
  async view(viewerId: string, targetId: string) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: {
        ...presentableUserSelect,
        status: true,
        onboardedAt: true,
        createdAt: true,
        profile: { select: { displayName: true, bio: true, photoKey: true, photoTint: true, pronouns: true, ...profileDetailsSelect } },
        photos: { orderBy: { position: 'asc' }, select: { storageKey: true, tint: true } },
        _count: { select: { followers: true, following: true, moments: true } },
        privacy: {
          select: {
            showAge: true,
            showDistance: true,
            showOnlineStatus: true,
            discoverable: true,
            whoCanMessage: true,
            shareVisits: true,
          },
        },
        interests: { select: { interest: { select: { id: true, slug: true, label: true, emoji: true } } } },
      },
    });
    if (!target || target.status !== 'ACTIVE' || !target.onboardedAt || !target.profile || !target.privacy) {
      throw ApiError.notFound('user_not_found', 'User not found');
    }
    const isSelf = viewerId === targetId;
    if (!isSelf && (await this.relations.isBlockedEitherWay(viewerId, targetId))) {
      throw ApiError.notFound('user_not_found', 'User not found');
    }

    const [conversation, myWave, theirWave, viewer, iFollow, followsMe] = await Promise.all([
      this.prisma.conversation.findUnique({ where: { pairKey: pairKey(viewerId, targetId) }, select: { id: true } }),
      this.prisma.wave.findUnique({ where: { senderId_recipientId: { senderId: viewerId, recipientId: targetId } } }),
      this.prisma.wave.findUnique({ where: { senderId_recipientId: { senderId: targetId, recipientId: viewerId } } }),
      this.prisma.user.findUnique({
        where: { id: viewerId },
        select: { verifiedAt: true, privacy: { select: { shareVisits: true } } },
      }),
      this.prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: viewerId, followeeId: targetId } }, select: { createdAt: true } }),
      this.prisma.follow.findUnique({ where: { followerId_followeeId: { followerId: targetId, followeeId: viewerId } }, select: { createdAt: true } }),
    ]);
    // Hidden from discovery: only people already talking to them can open the profile.
    if (!isSelf && !target.privacy.discoverable && !conversation) {
      throw ApiError.notFound('user_not_found', 'User not found');
    }

    if (!isSelf && target.privacy.shareVisits && viewer?.privacy?.shareVisits) {
      await this.prisma.profileVisit.upsert({
        where: { visitorId_visitedId: { visitorId: viewerId, visitedId: targetId } },
        create: { visitorId: viewerId, visitedId: targetId },
        update: { visitedAt: new Date() },
      });
    }

    const [distance, online, privateAlbum] = await Promise.all([
      isSelf ? null : this.discovery.distanceBetween(viewerId, targetId),
      this.presence.isOnline(targetId),
      this.privateAlbum.summary(viewerId, targetId),
    ]);
    const card = await this.presenter.card(toPresentable(target, distance), online);
    const extraPhotos = await Promise.all(target.photos.map(async (p) => ({ url: await this.storage.url(p.storageKey), tint: p.tint })));
    return {
      ...card,
      pronouns: target.profile.pronouns,
      details: toProfileDetails(target.profile),
      photos: [{ url: card.photoUrl, tint: card.photoTint }, ...extraPhotos].filter((p) => p.url !== null),
      interests: target.interests.map((row) => row.interest),
      memberSince: target.createdAt.toISOString(),
      stats: { followers: target._count.followers, following: target._count.following, moments: target._count.moments },
      relationship: {
        isSelf,
        following: iFollow !== null,
        followsMe: followsMe !== null,
        conversationId: conversation?.id ?? null,
        wavedAt: myWave?.createdAt.toISOString() ?? null,
        wavedAtMe: theirWave !== null,
        // Messages go straight through: possible in an existing conversation, or when their
        // "who can message me" setting lets the viewer start one.
        canMessage: !isSelf && (conversation !== null || policyAllowsNewChat(target.privacy.whoCanMessage, viewer?.verifiedAt != null)),
      },
      privateAlbum,
    };
  }
}
