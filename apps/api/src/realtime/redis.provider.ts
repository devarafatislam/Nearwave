import { Logger, type Provider } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

export const REDIS = Symbol('REDIS');

/** A shared ioredis client, or `null` when REDIS_URL is not set (single-instance mode). */
export const redisProvider: Provider = {
  provide: REDIS,
  inject: [ENV],
  useFactory: (env: Env): Redis | null => {
    if (!env.REDIS_URL) {
      new Logger('Redis').warn('REDIS_URL not set: presence is kept in memory (run a single API instance)');
      return null;
    }
    return new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2, lazyConnect: false });
  },
};
