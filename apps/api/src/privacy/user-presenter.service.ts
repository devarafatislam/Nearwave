import { Injectable } from '@nestjs/common';
import { StorageService } from '../uploads/storage.service.js';
import { ageOn } from '../common/age.js';
import { toPublicDistance, type PublicDistance } from '../common/geo.js';

/** What other users may see about someone in lists (Nearby, Discover, chats, requests). */
export interface PublicUserCard {
  id: string;
  displayName: string;
  /** Null when the user hides their age. */
  age: number | null;
  bio: string;
  photoUrl: string | null;
  photoTint: string | null;
  verified: boolean;
  /** Null when either side has no location or the user hides their distance. Always bucketed. */
  distance: PublicDistance | null;
  /** False when offline OR when the user hides their online status. */
  online: boolean;
  /** Rounded down to 5 minutes; null when hidden. */
  lastActiveAt: string | null;
}

export interface PresentableUser {
  id: string;
  displayName: string;
  bio: string;
  photoKey: string | null;
  photoTint: string | null;
  dateOfBirth: Date | null;
  verifiedAt: Date | null;
  lastActiveAt: Date;
  showAge: boolean;
  showDistance: boolean;
  showOnlineStatus: boolean;
  /** Exact metres from the viewer; bucketed here and never returned as-is. */
  distanceMeters: number | null;
}

const FIVE_MINUTES = 5 * 60 * 1000;

/** The single place that applies each user's visibility settings to what others receive. */
@Injectable()
export class UserPresenter {
  constructor(private readonly storage: StorageService) {}

  async card(user: PresentableUser, online: boolean): Promise<PublicUserCard> {
    return {
      id: user.id,
      displayName: user.displayName,
      age: user.showAge && user.dateOfBirth ? ageOn(user.dateOfBirth) : null,
      bio: user.bio,
      photoUrl: await this.storage.url(user.photoKey),
      photoTint: user.photoTint,
      verified: user.verifiedAt !== null,
      distance: user.showDistance && user.distanceMeters !== null ? toPublicDistance(user.distanceMeters) : null,
      online: user.showOnlineStatus && online,
      lastActiveAt: user.showOnlineStatus
        ? new Date(Math.floor(user.lastActiveAt.getTime() / FIVE_MINUTES) * FIVE_MINUTES).toISOString()
        : null,
    };
  }
}

/** Prisma `select` that loads everything `UserPresenter.card` needs (minus distance). */
export const presentableUserSelect = {
  id: true,
  dateOfBirth: true,
  verifiedAt: true,
  lastActiveAt: true,
  profile: { select: { displayName: true, bio: true, photoKey: true, photoTint: true } },
  privacy: { select: { showAge: true, showDistance: true, showOnlineStatus: true } },
} as const;

export function toPresentable(
  row: {
    id: string;
    dateOfBirth: Date | null;
    verifiedAt: Date | null;
    lastActiveAt: Date;
    profile: { displayName: string; bio: string; photoKey: string | null; photoTint: string | null } | null;
    privacy: { showAge: boolean; showDistance: boolean; showOnlineStatus: boolean } | null;
  },
  distanceMeters: number | null = null,
): PresentableUser {
  return {
    id: row.id,
    displayName: row.profile?.displayName ?? 'Nearwave member',
    bio: row.profile?.bio ?? '',
    photoKey: row.profile?.photoKey ?? null,
    photoTint: row.profile?.photoTint ?? null,
    dateOfBirth: row.dateOfBirth,
    verifiedAt: row.verifiedAt,
    lastActiveAt: row.lastActiveAt,
    showAge: row.privacy?.showAge ?? false,
    showDistance: row.privacy?.showDistance ?? false,
    showOnlineStatus: row.privacy?.showOnlineStatus ?? false,
    distanceMeters,
  };
}
