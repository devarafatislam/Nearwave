import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { ApiError } from '../common/errors.js';

/**
 * Features that may become part of a paid plan later. Today they are all free (ALL_FEATURES_FREE),
 * but every one is already checked through `EntitlementsService`, so introducing a plan is a change
 * in one place (`has`), not a hunt through the codebase.
 */
export const PREMIUM_FEATURES = {
  see_visitors: 'See who viewed your profile',
  incognito: 'Browse without appearing in Nearby',
  advanced_filters: 'Filter by position, body type, height, weight and more',
  flash_photos: 'Send view-once photos',
  extra_photos: 'More photos on your profile',
  private_album: 'A private album you share with the people you choose',
} as const;

export type PremiumFeature = keyof typeof PREMIUM_FEATURES;
export type Plan = 'FREE';

@Injectable()
export class EntitlementsService {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async plan(_userId: string): Promise<Plan> {
    return 'FREE';
  }

  async has(_userId: string, _feature: PremiumFeature): Promise<boolean> {
    if (this.env.ALL_FEATURES_FREE) return true;
    // Paid plans plug in here: look up the member's active subscription and its features.
    return false;
  }

  async require(userId: string, feature: PremiumFeature): Promise<void> {
    if (!(await this.has(userId, feature))) {
      throw new ApiError(403, 'premium_required', `${PREMIUM_FEATURES[feature]} is part of a premium plan`, { feature });
    }
  }

  /** What the app shows: the plan and which features this member can use right now. */
  async summary(userId: string) {
    const features = Object.keys(PREMIUM_FEATURES) as PremiumFeature[];
    const unlocked = await Promise.all(features.map(async (f) => ((await this.has(userId, f)) ? f : null)));
    return { plan: await this.plan(userId), allFeaturesFree: this.env.ALL_FEATURES_FREE, features: unlocked.filter((f) => f !== null) };
  }
}

@Global()
@Module({ providers: [EntitlementsService], exports: [EntitlementsService] })
export class EntitlementsModule {}
