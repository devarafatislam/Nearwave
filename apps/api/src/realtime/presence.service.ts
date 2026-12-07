import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { REDIS } from './redis.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** A user counts as online while any socket of theirs has sent a heartbeat within this window. */
const ONLINE_TTL_SECONDS = 75;
/** `users.last_active_at` is written at most this often per user. */
const LAST_ACTIVE_WRITE_MS = 60_000;

/**
 * Who is online right now. Sockets per user are counted on this instance; the shared "online" flag
 * lives in Redis with a TTL (or in memory without Redis), so a crashed instance cannot leave users
 * stuck online forever. Visibility rules (showOnlineStatus) are applied by callers, not here.
 */
@Injectable()
export class PresenceService implements OnModuleDestroy {
  private readonly logger = new Logger(PresenceService.name);
  private readonly localSockets = new Map<string, number>();
  private readonly memoryOnline = new Map<string, number>(); // userId → expiry (ms), memory mode only
  private readonly lastWrite = new Map<string, number>();

  constructor(
    @Inject(REDIS) private readonly redis: Redis | null,
    private readonly prisma: PrismaService,
  ) {}

  /** Returns true when this is the user's first live socket (they just came online). */
  async connected(userId: string): Promise<boolean> {
    const count = (this.localSockets.get(userId) ?? 0) + 1;
    this.localSockets.set(userId, count);
    const wasOnline = await this.isOnline(userId);
    await this.heartbeat(userId, true);
    return !wasOnline;
  }

  /** Returns true when the user has no sockets left on this instance (they went offline). */
  async disconnected(userId: string): Promise<boolean> {
    const count = (this.localSockets.get(userId) ?? 1) - 1;
    if (count > 0) {
      this.localSockets.set(userId, count);
      return false;
    }
    this.localSockets.delete(userId);
    if (this.redis) await this.redis.del(key(userId));
    else this.memoryOnline.delete(userId);
    await this.touchLastActive(userId, true);
    return true;
  }

  async heartbeat(userId: string, force = false): Promise<void> {
    if (this.redis) await this.redis.set(key(userId), '1', 'EX', ONLINE_TTL_SECONDS);
    else this.memoryOnline.set(userId, Date.now() + ONLINE_TTL_SECONDS * 1000);
    await this.touchLastActive(userId, force);
  }

  async isOnline(userId: string): Promise<boolean> {
    return (await this.onlineAmong([userId])).has(userId);
  }

  async onlineAmong(userIds: readonly string[]): Promise<Set<string>> {
    const online = new Set<string>();
    if (userIds.length === 0) return online;
    if (this.redis) {
      const values = await this.redis.mget(...userIds.map(key));
      values.forEach((value, i) => value && online.add(userIds[i]!));
      return online;
    }
    const now = Date.now();
    for (const id of userIds) {
      const expiry = this.memoryOnline.get(id);
      if (expiry && expiry > now) online.add(id);
    }
    return online;
  }

  /** Recent activity also counts for "active recently" sorting, so write it (throttled). */
  async touchLastActive(userId: string, force = false): Promise<void> {
    const now = Date.now();
    if (!force && now - (this.lastWrite.get(userId) ?? 0) < LAST_ACTIVE_WRITE_MS) return;
    this.lastWrite.set(userId, now);
    try {
      await this.prisma.user.updateMany({ where: { id: userId }, data: { lastActiveAt: new Date(now) } });
    } catch (error) {
      this.logger.warn(`lastActiveAt write failed: ${String(error)}`);
    }
  }

  async onModuleDestroy() {
    await this.redis?.quit().catch(() => undefined);
  }
}

function key(userId: string) {
  return `presence:${userId}`;
}
