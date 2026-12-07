import type { AccountStatus, UserRole } from '../generated/prisma/enums.js';

/**
 * The user as the request sees it. Loaded fresh from the database on every request
 * (never from token claims), so a suspension, role change or deletion applies at once.
 */
export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  emailVerified: boolean;
  onboarded: boolean;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
  }
}
