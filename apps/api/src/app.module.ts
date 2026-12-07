import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { loadEnv } from './config/env.js';
import { AppConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { AuthModule } from './auth/auth.module.js';
import { AccessModule } from './auth/access.module.js';
import { RateLimitModule } from './rate-limit.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { UploadsModule } from './uploads/uploads.module.js';
import { PrivacyModule } from './privacy/privacy.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { UsersModule } from './users/users.module.js';
import { ProfilesModule } from './profiles/profiles.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { DiscoveryModule } from './discovery/discovery.module.js';
import { SocialModule } from './social/social.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { ModerationModule } from './moderation/moderation.module.js';
import { AdminModule } from './admin/admin.module.js';
import { EntitlementsModule } from './entitlements/entitlements.service.js';
import { MomentsModule } from './moments/moments.module.js';
import { HealthController } from './health.controller.js';

const env = loadEnv();

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    // Global guards run in root import order: authentication → account state → rate limiting.
    AuthenticationModule.forRoot({
      accessToken: { key: env.JWT_SECRET, ttl: env.ACCESS_TOKEN_TTL as `${number}m`, issuer: 'nearwave', audience: 'nearwave-app' },
      refreshToken: { ttl: env.REFRESH_TOKEN_TTL as `${number}d`, absoluteTtl: '180d' },
    }),
    AccessModule,
    RateLimitModule,
    AuthModule,
    EntitlementsModule,
    RealtimeModule,
    UploadsModule,
    PrivacyModule,
    NotificationsModule,
    UsersModule,
    ProfilesModule,
    LocationsModule,
    DiscoveryModule,
    SocialModule,
    MessagingModule,
    ModerationModule,
    AdminModule,
    MomentsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
