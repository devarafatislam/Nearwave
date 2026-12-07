import { Injectable } from '@nestjs/common';
import { DiscoveryRepository, type NearbySort } from './discovery.repository.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { PresenceService } from '../realtime/presence.service.js';
import { UserPresenter, type PublicUserCard } from '../privacy/user-presenter.service.js';
import { ApiError } from '../common/errors.js';
import { MAX_RADIUS_KM } from '../common/geo.js';
import { EntitlementsService } from '../entitlements/entitlements.service.js';

export interface NearbyParams {
  radiusKm?: number;
  sort: NearbySort;
  ageMin?: number;
  ageMax?: number;
  online: boolean;
  recent: boolean;
  interest?: string;
  q?: string;
  following?: boolean;
  lookingFor?: string[];
  position?: string[];
  bodyType?: string[];
  genderIdentity?: string[];
  orientation?: string[];
  relationship?: string[];
  heightMin?: number;
  heightMax?: number;
  weightMin?: number;
  weightMax?: number;
  limit: number;
  offset: number;
}

export interface NearbyPage {
  items: PublicUserCard[];
  nextOffset: number | null;
  radiusKm: number;
}

/** Results deeper than this are not served: discovery is about who is near, not crawling everyone. */
const MAX_OFFSET = 600;

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: DiscoveryRepository,
    private readonly privacy: PrivacyService,
    private readonly presence: PresenceService,
    private readonly presenter: UserPresenter,
    private readonly entitlements: EntitlementsService,
  ) {}

  async nearby(viewerId: string, params: NearbyParams): Promise<NearbyPage> {
    const prefs = await this.privacy.get(viewerId);
    // Reciprocity: you only see people nearby while you share your own location.
    if (!prefs.locationSharing || !(await this.repo.hasLocation(viewerId))) {
      throw ApiError.conflict('location_required', 'Turn on location sharing to see people nearby');
    }
    if (params.offset > MAX_OFFSET) return { items: [], nextOffset: null, radiusKm: params.radiusKm ?? prefs.radiusKm };

    const radiusKm = Math.min(params.radiusKm ?? prefs.radiusKm, MAX_RADIUS_KM);
    const ageMin = params.ageMin ?? prefs.ageMin;
    const ageMax = params.ageMax ?? prefs.ageMax;
    if (ageMin > ageMax) throw ApiError.badRequest('age_range_invalid', 'Minimum age must not exceed maximum age');
    const advanced = [params.lookingFor, params.position, params.bodyType, params.genderIdentity, params.orientation, params.relationship].some(
      (list) => list && list.length > 0,
    ) || [params.heightMin, params.heightMax, params.weightMin, params.weightMax].some((v) => v !== undefined);
    if (advanced) await this.entitlements.require(viewerId, 'advanced_filters');

    const rows = await this.repo.nearby({
      viewerId,
      radiusKm,
      sort: params.sort,
      ageMin,
      ageMax,
      onlineOnly: params.online,
      recentOnly: params.recent,
      interest: params.interest,
      text: params.q?.trim() || undefined,
      followingOnly: params.following,
      lookingFor: params.lookingFor,
      positions: params.position,
      bodyTypes: params.bodyType,
      genderIdentities: params.genderIdentity,
      orientations: params.orientation,
      relationshipStatuses: params.relationship,
      heightMin: params.heightMin,
      heightMax: params.heightMax,
      weightMin: params.weightMin,
      weightMax: params.weightMax,
      limit: params.limit + 1,
      offset: params.offset,
    });
    const hasMore = rows.length > params.limit;
    const page = rows.slice(0, params.limit);
    const online = await this.presence.onlineAmong(page.map((row) => row.id));

    let items = await Promise.all(
      page.map((row) =>
        this.presenter.card(
          {
            id: row.id,
            displayName: row.display_name,
            bio: row.bio,
            photoKey: row.photo_key,
            photoTint: row.photo_tint,
            dateOfBirth: row.date_of_birth,
            verifiedAt: row.verified_at,
            lastActiveAt: row.last_active_at,
            showAge: row.show_age,
            showDistance: row.show_distance,
            showOnlineStatus: row.show_online_status,
            distanceMeters: row.distance_m,
          },
          online.has(row.id),
        ),
      ),
    );
    // "Online now" is confirmed against live presence, not only the last-active window.
    if (params.online) items = items.filter((item) => item.online);

    return { items, nextOffset: hasMore ? params.offset + params.limit : null, radiusKm };
  }
}
