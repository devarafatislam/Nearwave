import { Inject, Injectable } from '@nestjs/common';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import type { VerificationPurpose } from '../generated/prisma/enums.js';
import { ApiError } from '../common/errors.js';

export const CODE_TTL_MS = 15 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;

export type CodeCheck = 'ok' | 'invalid' | 'expired' | 'locked';

/**
 * Six-digit codes for email verification and password reset (easier to use on a phone than links).
 * Only an HMAC of the code is stored; each code expires after 15 minutes and locks after 5 wrong tries,
 * so the 1-in-a-million guess space cannot be brute-forced.
 */
@Injectable()
export class VerificationCodesService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Creates a fresh code (invalidating older ones for the same purpose) and returns it for delivery. */
  async issue(userId: string, purpose: VerificationPurpose, now = new Date()): Promise<string> {
    const latest = await this.prisma.verificationCode.findFirst({
      where: { userId, purpose },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (latest && now.getTime() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      throw ApiError.tooMany('code_cooldown', 'Please wait a minute before requesting another code');
    }
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.prisma.$transaction([
      this.prisma.verificationCode.deleteMany({ where: { userId, purpose } }),
      this.prisma.verificationCode.create({
        data: { userId, purpose, codeHash: this.hash(userId, purpose, code), expiresAt: new Date(now.getTime() + CODE_TTL_MS) },
      }),
    ]);
    return code;
  }

  /** Checks and, on success, consumes the code. Each wrong attempt is counted atomically. */
  async consume(userId: string, purpose: VerificationPurpose, code: string, now = new Date()): Promise<CodeCheck> {
    const row = await this.prisma.verificationCode.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) return 'invalid';
    if (row.expiresAt <= now) return 'expired';
    if (row.attempts >= MAX_ATTEMPTS) return 'locked';

    const expected = Buffer.from(row.codeHash, 'hex');
    const actual = Buffer.from(this.hash(userId, purpose, code), 'hex');
    if (!timingSafeEqual(expected, actual)) {
      // Conditional increment: concurrent guesses cannot exceed the cap.
      await this.prisma.verificationCode.updateMany({
        where: { id: row.id, attempts: { lt: MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      return 'invalid';
    }
    const { count } = await this.prisma.verificationCode.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: now },
    });
    return count === 1 ? 'ok' : 'invalid';
  }

  private hash(userId: string, purpose: VerificationPurpose, code: string): string {
    return createHmac('sha256', this.env.JWT_SECRET).update(`${purpose}:${userId}:${code}`).digest('hex');
  }
}
