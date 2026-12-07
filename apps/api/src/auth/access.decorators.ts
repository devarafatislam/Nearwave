import { SetMetadata } from '@nestjs/common';

export const ACCESS_LEVEL = 'nearwave:access-level';

/**
 * How far along an account must be to call a route (checked by `AccountStateGuard`):
 * - `restricted`: any signed-in account, even suspended (read own account, delete it, sign out)
 * - `incomplete`: active accounts still verifying email / onboarding
 * - default (no decorator): active, verified, fully onboarded adults
 * - `admin`: active administrators
 */
export type AccessLevel = 'restricted' | 'incomplete' | 'admin';

export const AllowRestricted = () => SetMetadata(ACCESS_LEVEL, 'restricted' satisfies AccessLevel);
export const AllowIncomplete = () => SetMetadata(ACCESS_LEVEL, 'incomplete' satisfies AccessLevel);
export const AdminOnly = () => SetMetadata(ACCESS_LEVEL, 'admin' satisfies AccessLevel);
