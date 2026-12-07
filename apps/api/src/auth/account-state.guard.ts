import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from './auth-user.js';
import { ACCESS_LEVEL, type AccessLevel } from './access.decorators.js';
import { ApiError } from '../common/errors.js';

/** Metadata key that @nestjs/authentication's `@Public()` sets (a global symbol). */
const AUTHENTICATION_PUBLIC = Symbol.for('@nestjs/authentication:public');

/**
 * Runs after the authentication guard (registered by AccessModule, imported after AuthModule). Public routes (no user) pass through; for signed-in users it
 * enforces account status, email verification, onboarding (which includes the 18+ check) and admin role.
 */
@Injectable()
export class AccountStateGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    // The authentication guard puts the user on the request (the async context is set up later).
    const user = context.switchToHttp().getRequest<{ user?: AuthUser | null }>().user ?? null;
    if (!user) {
      const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(AUTHENTICATION_PUBLIC, [
        context.getHandler(),
        context.getClass(),
      ]);
      // Fail closed: a protected route without a user means authentication did not run first.
      if (!isPublic) throw ApiError.unauthorized('unauthenticated', 'Sign in to continue');
      return true;
    }

    const level = this.reflector.getAllAndOverride<AccessLevel | undefined>(ACCESS_LEVEL, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (level === 'restricted') return true;

    if (user.status !== 'ACTIVE') {
      throw ApiError.forbidden('account_suspended', 'This account is suspended');
    }
    if (level === 'incomplete') return true;
    if (level === 'admin') {
      if (user.role !== 'ADMIN') throw ApiError.forbidden('admin_only', 'Administrators only');
      return true;
    }
    if (!user.emailVerified) throw ApiError.forbidden('email_unverified', 'Verify your email first');
    if (!user.onboarded) throw ApiError.forbidden('onboarding_incomplete', 'Finish setting up your profile first');
    return true;
  }
}
