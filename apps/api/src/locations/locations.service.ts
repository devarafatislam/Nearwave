import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { ApiError } from '../common/errors.js';
import { MAX_ACCEPTED_ACCURACY_M, snapToGrid } from '../common/geo.js';

export interface LocationUpdate {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
  ) {}

  /**
   * Stores the user's current position, snapped to a ~110 m grid. Sending a location is the explicit
   * opt-in: it turns location sharing on. Only the latest position is kept (an upsert, no history).
   */
  async update(userId: string, input: LocationUpdate) {
    if (input.accuracy !== undefined && input.accuracy > MAX_ACCEPTED_ACCURACY_M) {
      throw ApiError.badRequest('location_inaccurate', 'Your location is not precise enough yet. Try again outdoors.');
    }
    const { latitude, longitude } = snapToGrid(input.latitude, input.longitude);
    const accuracyM = input.accuracy === undefined ? null : Math.round(input.accuracy);
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.userLocation.upsert({
        where: { userId },
        create: { userId, latitude, longitude, accuracyM, updatedAt: now },
        update: { latitude, longitude, accuracyM, updatedAt: now },
      }),
      this.prisma.userPrivacySettings.upsert({
        where: { userId },
        create: { userId, locationSharing: true },
        update: { locationSharing: true },
      }),
    ]);
    await this.presence.touchLastActive(userId);
    return { sharing: true, updatedAt: now.toISOString() };
  }

  /** Pauses sharing: the stored position is deleted outright and the user leaves Nearby at once. */
  async pause(userId: string) {
    await this.prisma.$transaction([
      this.prisma.userLocation.deleteMany({ where: { userId } }),
      this.prisma.userPrivacySettings.upsert({
        where: { userId },
        create: { userId, locationSharing: false },
        update: { locationSharing: false },
      }),
    ]);
    return { sharing: false, updatedAt: null };
  }
}
