import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import type { Redis } from 'ioredis';
import { PrismaService } from './prisma/prisma.service.js';
import { REDIS } from './realtime/redis.provider.js';

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis | null,
  ) {}

  /** Liveness + readiness: the database (and Redis when configured) must answer. */
  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      if (this.redis) await this.redis.ping();
    } catch {
      throw new ServiceUnavailableException({ status: 'unavailable' });
    }
    return { status: 'ok', redis: this.redis ? 'connected' : 'disabled' };
  }
}
