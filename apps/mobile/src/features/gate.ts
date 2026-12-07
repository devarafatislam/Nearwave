import type { Href } from 'expo-router';
import type { Account } from '@/api/types';

/**
 * Where an account belongs right now. Every group layout uses this, so a user can never land on
 * a screen their account state doesn't allow (the API enforces the same rules server-side).
 */
export function destinationFor(account: Account | undefined): Href | null {
  if (!account) return null;
  if (account.status !== 'ACTIVE') return '/suspended';
  const o = account.onboarding;
  if (!o.emailVerified) return '/verify-email';
  if (!o.profile) return '/profile-setup';
  if (!o.photo) return '/photo';
  if (!o.dateOfBirth) return '/birthday';
  if (!o.complete) return '/location';
  return '/nearby';
}
