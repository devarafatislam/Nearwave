import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

export type NearbySort = 'distance' | 'active' | 'new';

export interface NearbyQuery {
  viewerId: string;
  radiusKm: number;
  sort: NearbySort;
  ageMin: number;
  ageMax: number;
  onlineOnly: boolean;
  recentOnly: boolean;
  interest?: string;
  text?: string;
  /** Only people the viewer follows. */
  followingOnly?: boolean;
  /** Advanced filters on profile details: a person matches when their value is in the list. */
  lookingFor?: string[];
  positions?: string[];
  bodyTypes?: string[];
  genderIdentities?: string[];
  orientations?: string[];
  relationshipStatuses?: string[];
  heightMin?: number;
  heightMax?: number;
  weightMin?: number;
  weightMax?: number;
  limit: number;
  offset: number;
}

export interface NearbyRow {
  id: string;
  display_name: string;
  bio: string;
  photo_key: string | null;
  photo_tint: string | null;
  date_of_birth: Date | null;
  verified_at: Date | null;
  last_active_at: Date;
  show_age: boolean;
  show_distance: boolean;
  show_online_status: boolean;
  distance_m: number;
}

/** A location older than this no longer says where someone is: they drop out of Nearby. */
export const LOCATION_STALE_DAYS = 14;
/** last_active_at is refreshed every minute while connected: this window means "connected now". */
const ONLINE_WINDOW = Prisma.sql`interval '3 minutes'`;

/**
 * All geo SQL lives here. It relies on PostgreSQL's cube + earthdistance extensions:
 * `earth_box(...) @> ll_to_earth(...)` is answered by the GiST index on user_locations,
 * and `earth_distance` gives exact metres for ordering (never returned to clients unrounded).
 * Moving to PostGIS later only means rewriting this file (ST_DWithin / <-> on a geography column).
 */
@Injectable()
export class DiscoveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async hasLocation(userId: string): Promise<boolean> {
    const row = await this.prisma.userLocation.findUnique({ where: { userId }, select: { userId: true } });
    return row !== null;
  }

  async nearby(q: NearbyQuery): Promise<NearbyRow[]> {
    const radiusM = q.radiusKm * 1000;
    const filters: Prisma.Sql[] = [discoverableBy(q.viewerId)];
    filters.push(Prisma.sql`earth_distance(me.e, ll_to_earth(l.latitude, l.longitude)) <= ${radiusM}`);
    filters.push(Prisma.sql`l.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS})`);
    // Age window: age >= ageMin  ⇔  born on or before today - ageMin years.
    filters.push(Prisma.sql`u.date_of_birth <= (CURRENT_DATE - make_interval(years => ${q.ageMin}))::date`);
    filters.push(Prisma.sql`u.date_of_birth > (CURRENT_DATE - make_interval(years => ${q.ageMax + 1}))::date`);
    if (q.onlineOnly) filters.push(Prisma.sql`ps.show_online_status AND u.last_active_at > now() - ${ONLINE_WINDOW}`);
    if (q.recentOnly) filters.push(Prisma.sql`u.last_active_at > now() - interval '24 hours'`);
    if (q.interest) {
      filters.push(Prisma.sql`EXISTS (
        SELECT 1 FROM user_interests ui JOIN interests i ON i.id = ui.interest_id
        WHERE ui.user_id = u.id AND i.slug = ${q.interest})`);
    }
    if (q.followingOnly) {
      filters.push(Prisma.sql`EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ${q.viewerId}::uuid AND f.followee_id = u.id)`);
    }
    // Detail filters only ever match people who chose to fill that detail in.
    if (q.lookingFor?.length) filters.push(Prisma.sql`p.looking_for && ${q.lookingFor}::text[]::"LookingFor"[]`);
    if (q.positions?.length) filters.push(Prisma.sql`p.position = ANY(${q.positions}::text[]::"Position"[])`);
    if (q.bodyTypes?.length) filters.push(Prisma.sql`p.body_type = ANY(${q.bodyTypes}::text[]::"BodyType"[])`);
    if (q.genderIdentities?.length) filters.push(Prisma.sql`p.gender_identity = ANY(${q.genderIdentities}::text[]::"GenderIdentity"[])`);
    if (q.orientations?.length) filters.push(Prisma.sql`p.orientation = ANY(${q.orientations}::text[]::"Orientation"[])`);
    if (q.relationshipStatuses?.length) {
      filters.push(Prisma.sql`p.relationship_status = ANY(${q.relationshipStatuses}::text[]::"RelationshipStatus"[])`);
    }
    if (q.heightMin !== undefined) filters.push(Prisma.sql`p.height_cm >= ${q.heightMin}`);
    if (q.heightMax !== undefined) filters.push(Prisma.sql`p.height_cm <= ${q.heightMax}`);
    if (q.weightMin !== undefined) filters.push(Prisma.sql`p.weight_kg >= ${q.weightMin}`);
    if (q.weightMax !== undefined) filters.push(Prisma.sql`p.weight_kg <= ${q.weightMax}`);
    if (q.text) {
      const pattern = `%${escapeLike(q.text)}%`;
      filters.push(Prisma.sql`(p.display_name ILIKE ${pattern} OR p.bio ILIKE ${pattern} OR EXISTS (
        SELECT 1 FROM user_interests ui JOIN interests i ON i.id = ui.interest_id
        WHERE ui.user_id = u.id AND i.label ILIKE ${pattern}))`);
    }

    const order =
      q.sort === 'active'
        ? Prisma.sql`u.last_active_at DESC, distance_m ASC, u.id`
        : q.sort === 'new'
          ? Prisma.sql`u.created_at DESC, u.id`
          : Prisma.sql`distance_m ASC, u.last_active_at DESC, u.id`;

    return this.prisma.$queryRaw<NearbyRow[]>`
      WITH me AS (
        SELECT ll_to_earth(latitude, longitude) AS e FROM user_locations WHERE user_id = ${q.viewerId}::uuid
      )
      SELECT u.id, p.display_name, p.bio, p.photo_key, p.photo_tint, u.date_of_birth, u.verified_at,
             u.last_active_at, ps.show_age, ps.show_distance, ps.show_online_status,
             earth_distance(me.e, ll_to_earth(l.latitude, l.longitude))::float8 AS distance_m
      FROM me
      JOIN user_locations l ON earth_box(me.e, ${radiusM}) @> ll_to_earth(l.latitude, l.longitude)
      JOIN users u ON u.id = l.user_id
      JOIN user_profiles p ON p.user_id = u.id
      JOIN user_privacy_settings ps ON ps.user_id = u.id
      WHERE ${Prisma.join(filters, ' AND ')}
      ORDER BY ${order}
      LIMIT ${q.limit} OFFSET ${q.offset}`;
  }

  /** Exact metres from the viewer to each of `ids` that has a current location. Server-side only. */
  async distancesFrom(viewerId: string, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; d: number }[]>`
      SELECT l.user_id::text AS id,
             earth_distance(ll_to_earth(me.latitude, me.longitude), ll_to_earth(l.latitude, l.longitude))::float8 AS d
      FROM user_locations me
      JOIN user_locations l ON l.user_id = ANY(${ids}::uuid[])
      WHERE me.user_id = ${viewerId}::uuid
        AND me.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS})
        AND l.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS})`;
    return new Map(rows.map((row) => [row.id, row.d]));
  }

  /**
   * Moment ids for the "Nearby" feed, newest first: posts by people the viewer could see in Nearby
   * within `radiusKm`, plus the viewer's own posts. Keyset-paginated on the (time-ordered) id.
   */
  async nearbyMomentIds(viewerId: string, radiusKm: number, before: string | undefined, limit: number): Promise<string[]> {
    const radiusM = radiusKm * 1000;
    const cursor = before ? Prisma.sql`AND m.id < ${before}::uuid` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      WITH me AS (
        SELECT ll_to_earth(latitude, longitude) AS e FROM user_locations WHERE user_id = ${viewerId}::uuid
      )
      SELECT m.id::text AS id
      FROM me
      JOIN user_locations l ON earth_box(me.e, ${radiusM}) @> ll_to_earth(l.latitude, l.longitude)
      JOIN users u ON u.id = l.user_id
      JOIN user_privacy_settings ps ON ps.user_id = u.id
      JOIN moments m ON m.author_id = u.id
      WHERE (
        u.id = ${viewerId}::uuid
        OR (${discoverableBy(viewerId)}
            AND earth_distance(me.e, ll_to_earth(l.latitude, l.longitude)) <= ${radiusM}
            AND l.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS}))
      ) ${cursor}
      ORDER BY m.id DESC
      LIMIT ${limit}`;
    return rows.map((row) => row.id);
  }

  /** Exact metres between two users, or null if either has no current location. Server-side only. */
  async distanceBetween(a: string, b: string): Promise<number | null> {
    const rows = await this.prisma.$queryRaw<{ d: number }[]>`
      SELECT earth_distance(ll_to_earth(la.latitude, la.longitude), ll_to_earth(lb.latitude, lb.longitude))::float8 AS d
      FROM user_locations la, user_locations lb
      WHERE la.user_id = ${a}::uuid AND lb.user_id = ${b}::uuid
        AND la.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS})
        AND lb.updated_at > now() - make_interval(days => ${LOCATION_STALE_DAYS})`;
    return rows[0]?.d ?? null;
  }
}

/**
 * Who may appear in someone's Nearby / Discover results: active, email-verified, onboarded adults
 * who are discoverable and share their location, with no block in either direction.
 * The 18+ condition is checked again here from the date of birth, as a second line of defence.
 */
export function discoverableBy(viewerId: string): Prisma.Sql {
  return Prisma.sql`
    u.id <> ${viewerId}::uuid
    AND u.status = 'ACTIVE'
    AND u.email_verified_at IS NOT NULL
    AND u.onboarded_at IS NOT NULL
    AND u.age_verification <> 'NONE'
    AND u.date_of_birth <= (CURRENT_DATE - interval '18 years')::date
    AND ps.discoverable
    AND ps.location_sharing
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks b
      WHERE (b.blocker_id = ${viewerId}::uuid AND b.blocked_id = u.id)
         OR (b.blocker_id = u.id AND b.blocked_id = ${viewerId}::uuid)
    )`;
}

function escapeLike(text: string) {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}
