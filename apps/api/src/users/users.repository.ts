import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from '../auth/auth-user.js';

const authUserSelect = {
  id: true,
  email: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  onboardedAt: true,
  suspendedUntil: true,
} as const;

/**
 * The only place that touches password hashes. Everything else receives an `AuthUser`,
 * so a hash can never end up in a response body or a log line.
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findAuthUser(id: string): Promise<AuthUser | null> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: authUserSelect });
    return row ? toAuthUser(await this.endExpiredSuspension(row)) : null;
  }

  async findCredentials(email: string): Promise<{ user: AuthUser; passwordHash: string } | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { ...authUserSelect, passwordHash: true },
    });
    return row ? { user: toAuthUser(await this.endExpiredSuspension(row)), passwordHash: row.passwordHash } : null;
  }

  async findIdByEmail(email: string): Promise<string | null> {
    const row = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) }, select: { id: true } });
    return row?.id ?? null;
  }

  /** Inserts the user with default privacy settings. Throws a unique violation if the email is taken. */
  async create(email: string, passwordHash: string, termsVersion: string): Promise<AuthUser> {
    const row = await this.prisma.user.create({
      data: {
        email: normalizeEmail(email),
        passwordHash,
        termsAcceptedAt: new Date(),
        termsVersion,
        privacy: { create: {} },
      },
      select: authUserSelect,
    });
    return toAuthUser(row);
  }

  async updatePasswordHash(id: string, passwordHash: string) {
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  async getPasswordHash(id: string): Promise<string | undefined> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: { passwordHash: true } });
    return row?.passwordHash;
  }

  /**
   * A temporary suspension ends by itself: the first request (or sign-in) after `suspendedUntil`
   * reactivates the account. The conditional write keeps a moderator's later decision intact.
   */
  private async endExpiredSuspension<T extends { id: string; status: AuthUser['status']; suspendedUntil: Date | null }>(row: T): Promise<T> {
    if (row.status !== 'SUSPENDED' || !row.suspendedUntil || row.suspendedUntil > new Date()) return row;
    const { count } = await this.prisma.user.updateMany({
      where: { id: row.id, status: 'SUSPENDED', suspendedUntil: row.suspendedUntil },
      data: { status: 'ACTIVE', suspendedUntil: null },
    });
    return count === 1 ? { ...row, status: 'ACTIVE', suspendedUntil: null } : row;
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toAuthUser(row: {
  id: string;
  email: string;
  role: AuthUser['role'];
  status: AuthUser['status'];
  emailVerifiedAt: Date | null;
  onboardedAt: Date | null;
}): AuthUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    emailVerified: row.emailVerifiedAt !== null,
    onboarded: row.onboardedAt !== null,
  };
}
