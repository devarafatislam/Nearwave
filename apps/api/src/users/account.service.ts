import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { StorageService } from '../uploads/storage.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { AuthService } from '../auth/auth.service.js';
import { ApiError } from '../common/errors.js';
import { MINIMUM_AGE, MAXIMUM_AGE, ageOn, parseCalendarDate } from '../common/age.js';
import { toProfileDetails } from '../common/profile-details.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly realtime: RealtimeService,
    private readonly auth: AuthService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** Everything the app needs to route the user: onboarding progress, account flags, own profile. */
  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        privacy: { select: { locationSharing: true } },
        interests: { include: { interest: true }, orderBy: { interest: { label: 'asc' } } },
        location: { select: { updatedAt: true } },
        photos: { orderBy: { position: 'asc' }, select: { id: true, storageKey: true, tint: true } },
        _count: { select: { followers: true, following: true, moments: true, privatePhotos: true } },
      },
    });
    if (!user) throw ApiError.notFound('user_not_found', 'Account not found');

    const hasProfile = Boolean(user.profile?.displayName);
    const hasPhoto = Boolean(user.profile?.photoKey);
    const hasDateOfBirth = user.ageVerification !== 'NONE';
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      /** End of a temporary suspension; null when not suspended or suspended until reinstated. */
      suspendedUntil: user.status === 'SUSPENDED' ? (user.suspendedUntil?.toISOString() ?? null) : null,
      emailVerified: user.emailVerifiedAt !== null,
      verified: user.verifiedAt !== null,
      age: user.dateOfBirth && hasDateOfBirth ? ageOn(user.dateOfBirth) : null,
      onboarded: user.onboardedAt !== null,
      onboarding: {
        emailVerified: user.emailVerifiedAt !== null,
        profile: hasProfile,
        photo: hasPhoto,
        dateOfBirth: hasDateOfBirth,
        complete: user.onboardedAt !== null,
      },
      locationSharing: user.privacy?.locationSharing ?? false,
      locationUpdatedAt: user.location?.updatedAt.toISOString() ?? null,
      profile: user.profile
        ? {
            displayName: user.profile.displayName,
            bio: user.profile.bio,
            pronouns: user.profile.pronouns,
            photoUrl: await this.storage.url(user.profile.photoKey),
            photoTint: user.profile.photoTint,
            details: toProfileDetails(user.profile),
            photos: await Promise.all(user.photos.map(async (p) => ({ id: p.id, url: await this.storage.url(p.storageKey), tint: p.tint }))),
            interests: user.interests.map(({ interest }) => ({
              id: interest.id,
              slug: interest.slug,
              label: interest.label,
              emoji: interest.emoji,
            })),
          }
        : null,
      stats: {
        followers: user._count.followers,
        following: user._count.following,
        moments: user._count.moments,
        privatePhotos: user._count.privatePhotos,
      },
      membership: await this.entitlements.summary(userId),
      createdAt: user.createdAt.toISOString(),
    };
  }

  /**
   * Records the date of birth exactly once. Under-18s are refused and the account is locked:
   * Nearwave is adults-only, and minors must never become discoverable by adults.
   */
  async setDateOfBirth(userId: string, value: string) {
    const date = parseCalendarDate(value);
    if (!date) throw ApiError.badRequest('dob_invalid', 'Enter a valid date of birth');
    const age = ageOn(date);
    if (age > MAXIMUM_AGE + 21 || date > new Date()) throw ApiError.badRequest('dob_invalid', 'Enter a valid date of birth');

    const current = await this.prisma.user.findUnique({ where: { id: userId }, select: { ageVerification: true } });
    if (current?.ageVerification !== 'NONE') {
      throw ApiError.conflict('dob_already_set', 'Your date of birth is already set. Contact support to correct it.');
    }

    if (age < MINIMUM_AGE) {
      await this.prisma.user.update({ where: { id: userId }, data: { dateOfBirth: date, status: 'SUSPENDED' } });
      await this.auth.revokeAll(userId);
      throw ApiError.forbidden('underage', 'Nearwave is only available to adults aged 18 and over.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { dateOfBirth: date, ageVerification: 'SELF_DECLARED' },
    });
    return { age };
  }

  async completeOnboarding(userId: string) {
    const state = await this.me(userId);
    const missing = Object.entries(state.onboarding)
      .filter(([step, done]) => step !== 'complete' && !done)
      .map(([step]) => step);
    if (missing.length > 0) {
      throw ApiError.badRequest('onboarding_steps_missing', `Still to do: ${missing.join(', ')}`);
    }
    await this.prisma.user.updateMany({ where: { id: userId, onboardedAt: null }, data: { onboardedAt: new Date() } });
    return this.me(userId);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    await this.auth.changePassword(userId, currentPassword, newPassword);
    this.realtime.disconnectUser(userId, 'password_changed');
  }

  /**
   * Permanent deletion. Every row that belongs to the user goes with them (database cascades),
   * including their messages, location, reports they filed and device tokens; then their media.
   * Reports made AGAINST them are deleted too, so moderators should act before honouring a
   * deletion that is under investigation (documented in docs/PRIVACY.md).
   */
  async deleteAccount(userId: string, password: string) {
    if (!(await this.auth.verifyPassword(userId, password))) {
      throw ApiError.forbidden('wrong_password', 'Your password is incorrect');
    }
    const media = await this.prisma.messageAttachment.findMany({
      where: { message: { senderId: userId } },
      select: { storageKey: true },
    });
    const profile = await this.prisma.userProfile.findUnique({ where: { userId }, select: { photoKey: true } });
    const momentPhotos = await this.prisma.momentPhoto.findMany({ where: { moment: { authorId: userId } }, select: { storageKey: true } });
    // Album photos are deleted one by one too: on S3/R2 `deletePrefix` is a no-op.
    const albumPhotos = await this.prisma.userPhoto.findMany({ where: { userId }, select: { storageKey: true } });
    const privatePhotos = await this.prisma.privatePhoto.findMany({ where: { userId }, select: { storageKey: true } });

    await this.auth.revokeAll(userId);
    await this.prisma.user.delete({ where: { id: userId } });
    this.realtime.disconnectUser(userId, 'account_deleted');

    await this.storage.delete(profile?.photoKey);
    await this.storage.deletePrefix('avatars', userId);
    await this.storage.deletePrefix('private', userId);
    await Promise.all([...media, ...momentPhotos, ...albumPhotos, ...privatePhotos].map((m) => this.storage.delete(m.storageKey)));
    this.logger.log(`Account ${userId} deleted`);
  }
}
