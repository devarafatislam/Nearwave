import { Global, Module } from '@nestjs/common';
import { redisProvider, REDIS } from './redis.provider.js';
import { PresenceService } from './presence.service.js';
import { RealtimeService } from './realtime.service.js';
import { RealtimeGateway } from './realtime.gateway.js';

@Global()
@Module({
  providers: [redisProvider, PresenceService, RealtimeService, RealtimeGateway],
  exports: [REDIS, PresenceService, RealtimeService],
})
export class RealtimeModule {}
