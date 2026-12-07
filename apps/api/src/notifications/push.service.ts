import { Inject, Injectable, Logger } from '@nestjs/common';
import { cert, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';
import { PrismaService } from '../prisma/prisma.service.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

export interface PushPayload {
  title: string;
  body: string;
  /** String values only (FCM requirement). Ids for deep links, never message content. */
  data: Record<string, string>;
}

const DEAD_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
]);

/** Firebase Cloud Messaging. Disabled (logs only) until FCM_SERVICE_ACCOUNT_B64 is configured. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly messaging?: Messaging;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENV) env: Env,
  ) {
    if (env.FCM_SERVICE_ACCOUNT_B64) {
      const credentials = JSON.parse(Buffer.from(env.FCM_SERVICE_ACCOUNT_B64, 'base64').toString('utf8')) as Record<string, string>;
      const app: App = initializeApp({ credential: cert(credentials) }, 'nearwave');
      this.messaging = getMessaging(app);
    } else {
      this.logger.warn('FCM_SERVICE_ACCOUNT_B64 not set: push notifications are disabled');
    }
  }

  /** Fire-and-forget delivery to every device of the user; dead tokens are pruned. */
  sendToUser(userId: string, payload: PushPayload): void {
    void this.deliver(userId, payload).catch((error: unknown) => this.logger.warn(`Push failed: ${String(error)}`));
  }

  private async deliver(userId: string, payload: PushPayload) {
    if (!this.messaging) return;
    const devices = await this.prisma.deviceToken.findMany({ where: { userId }, select: { token: true } });
    if (devices.length === 0) return;
    const tokens = devices.map((d) => d.token);
    const result = await this.messaging.sendEachForMulticast({
      tokens,
      notification: { title: payload.title, body: payload.body },
      data: payload.data,
      android: { priority: 'high', notification: { channelId: 'messages' } },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    const dead = result.responses
      .map((response, i) => (!response.success && DEAD_TOKEN_CODES.has(response.error?.code ?? '') ? tokens[i] : null))
      .filter((token): token is string => token !== null);
    if (dead.length > 0) await this.prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
  }
}
