import { Controller, Get, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { DiscoveryService } from './discovery.service.js';
import { radiusSchema } from '../privacy/privacy.schemas.js';
import { enumListParam } from '../common/profile-details.js';
import { BodyType, GenderIdentity, LookingFor, Orientation, Position, RelationshipStatus } from '../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';

const nearbyQuerySchema = z.object({
  radiusKm: radiusSchema.optional(),
  sort: z.enum(['distance', 'active', 'new']).default('distance'),
  ageMin: z.coerce.number().int().min(18).max(99).optional(),
  ageMax: z.coerce.number().int().min(18).max(99).optional(),
  online: z.stringbool().default(false),
  recent: z.stringbool().default(false),
  interest: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(),
  q: z.string().trim().max(60).optional(),
  following: z.stringbool().default(false),
  lookingFor: enumListParam(LookingFor).optional(),
  position: enumListParam(Position).optional(),
  bodyType: enumListParam(BodyType).optional(),
  genderIdentity: enumListParam(GenderIdentity).optional(),
  orientation: enumListParam(Orientation).optional(),
  relationship: enumListParam(RelationshipStatus).optional(),
  heightMin: z.coerce.number().int().min(120).max(230).optional(),
  heightMax: z.coerce.number().int().min(120).max(230).optional(),
  weightMin: z.coerce.number().int().min(35).max(250).optional(),
  weightMax: z.coerce.number().int().min(35).max(250).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});
type NearbyQueryInput = z.infer<typeof nearbyQuerySchema>;

const searchQuerySchema = nearbyQuerySchema.extend({ q: z.string().trim().min(1).max(60) });

@ApiTags('discovery')
@Controller()
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  /** People near the signed-in user, nearest first by default. */
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('nearby')
  nearby(@CurrentUser() user: AuthUser, @Query({ schema: nearbyQuerySchema }) query: NearbyQueryInput) {
    return this.discovery.nearby(user.id, query);
  }

  /** Text search over names, bios and interests, limited to the 50 km area around the user. */
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('discover/search')
  search(@CurrentUser() user: AuthUser, @Query({ schema: searchQuerySchema }) query: z.infer<typeof searchQuerySchema>) {
    return this.discovery.nearby(user.id, { ...query, radiusKm: query.radiusKm ?? 50 });
  }
}
