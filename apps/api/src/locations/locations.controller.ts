import { Body, Controller, Delete, HttpCode, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { LocationsService } from './locations.service.js';
import { AllowIncomplete } from '../auth/access.decorators.js';
import type { AuthUser } from '../auth/auth-user.js';

const locationSchema = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100_000).optional(),
});

@ApiTags('location')
@Controller('me/location')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  /**
   * Foreground updates only: the app sends one when it opens, when it returns to the foreground,
   * and at most every few minutes while in use. The tight throttle also blunts location-spoofing
   * attempts to triangulate other users from repeated distance readings.
   */
  @AllowIncomplete()
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Put()
  update(@CurrentUser() user: AuthUser, @Body({ schema: locationSchema }) body: z.infer<typeof locationSchema>) {
    return this.locations.update(user.id, body);
  }

  @AllowIncomplete()
  @Delete()
  @HttpCode(200)
  pause(@CurrentUser() user: AuthUser) {
    return this.locations.pause(user.id);
  }
}
