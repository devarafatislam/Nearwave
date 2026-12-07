import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { loadEnv } from './config/env.js';

/**
 * Imported after AuthModule: global guards run in module order, so `req.user` is set here and
 * signed-in users are limited per account, anonymous callers per IP.
 * Counters are in memory; with several API instances, plug a Redis ThrottlerStorage in here.
 */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: loadEnv().THROTTLE_LIMIT }],
      getTracker: (req: { user?: { id: string } | null; ip?: string }) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
      skipIf: () => process.env.NODE_ENV === 'test' && process.env.THROTTLE_IN_TESTS !== 'true',
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
