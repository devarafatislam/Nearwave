import { Injectable } from '@nestjs/common';
import { AuthenticationStorage, type RefreshTokenRecord, type RefreshTokenStore } from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { Prisma } from '../generated/prisma/client.js';

/** Fallback lifetime of a revocation marker when the family's own expiry is unknown. */
const REVOCATION_FALLBACK_MS = 90 * 24 * 3600 * 1000;

/**
 * Refresh-token storage in PostgreSQL (`user_sessions`), following the contract of
 * @nestjs/authentication: rotation is a single conditional write, and revoking a family
 * also covers tokens of that family saved later (a separate `revoked_session_families` row).
 * Only SHA-256 ids of tokens are stored, never the tokens.
 */
@Injectable()
export class PrismaRefreshTokenStore implements RefreshTokenStore {
  constructor(
    private readonly prisma: PrismaService,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const row = await this.prisma.userSession.findUnique({ where: { id } });
    if (!row) return undefined;
    const record: RefreshTokenRecord = {
      id: row.id,
      familyId: row.familyId,
      userId: row.userId,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      familyExpiresAt: row.familyExpiresAt,
    };
    if (row.usedAt) record.usedAt = row.usedAt;
    if (row.claims !== null && typeof row.claims === 'object') record.claims = row.claims as Record<string, unknown>;
    return record;
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    const now = record.createdAt;
    await this.prisma.$transaction([
      // Keep the tables bounded: families past their absolute lifetime can never be used again.
      this.prisma.userSession.deleteMany({ where: { familyExpiresAt: { lt: now } } }),
      this.prisma.revokedSessionFamily.deleteMany({ where: { expiresAt: { lt: now } } }),
      this.prisma.userSession.create({
        data: {
          id: record.id,
          familyId: record.familyId,
          userId: record.userId,
          createdAt: record.createdAt,
          expiresAt: record.expiresAt,
          familyExpiresAt: record.familyExpiresAt,
          usedAt: record.usedAt ?? null,
          claims: record.claims ? (record.claims as Prisma.InputJsonValue) : Prisma.DbNull,
        },
      }),
    ]);
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.userSession.updateMany({ where: { id, usedAt: null }, data: { usedAt: at } });
    return count === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    const sample = await this.prisma.userSession.findFirst({
      where: { familyId },
      select: { userId: true, familyExpiresAt: true },
    });
    await this.prisma.revokedSessionFamily.createMany({
      data: [
        {
          familyId,
          userId: sample?.userId ?? null,
          expiresAt: sample?.familyExpiresAt ?? new Date(Date.now() + REVOCATION_FALLBACK_MS),
        },
      ],
      skipDuplicates: true,
    });
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const row = await this.prisma.revokedSessionFamily.findUnique({ where: { familyId }, select: { familyId: true } });
    return row !== null;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    const families = await this.prisma.userSession.groupBy({
      by: ['familyId'],
      where: { userId },
      _max: { familyExpiresAt: true },
    });
    if (families.length === 0) return;
    await this.prisma.revokedSessionFamily.createMany({
      data: families.map((family) => ({
        familyId: family.familyId,
        userId,
        expiresAt: family._max.familyExpiresAt ?? new Date(Date.now() + REVOCATION_FALLBACK_MS),
      })),
      skipDuplicates: true,
    });
  }
}
