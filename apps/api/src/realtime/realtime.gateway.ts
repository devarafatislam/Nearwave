import { Inject, Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { JwtVerifier } from '@nestjs/authentication';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { ENV } from '../config/config.module.js';
import { loadEnv, type Env } from '../config/env.js';
import { corsOptions } from '../configure-app.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PresenceService } from './presence.service.js';
import { RealtimeService, userRoom } from './realtime.service.js';
import { RelationsService } from '../privacy/relations.service.js';

interface SocketData {
  userId: string;
  /** conversationId → time the membership check passed (re-checked after a minute). */
  allowed: Map<string, number>;
}
type AppSocket = Socket<Record<string, never>, Record<string, never>, Record<string, never>, SocketData>;

const typingSchema = z.object({ conversationId: z.uuid(), typing: z.boolean() });
const MEMBERSHIP_CACHE_MS = 60_000;

/**
 * Socket.IO entry point. Clients authenticate in the handshake (`auth: { token }`) with the same
 * access token as the REST API. The socket is closed when that token expires; the client reconnects
 * with a fresh one. Everything that changes data goes through REST: the socket only delivers events,
 * typing indicators and heartbeats.
 */
@WebSocketGateway({ cors: corsOptions(loadEnv()), pingInterval: 25_000, pingTimeout: 20_000 })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly verifier: JwtVerifier;

  @WebSocketServer() server!: Server;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    private readonly relations: RelationsService,
  ) {
    this.verifier = new JwtVerifier({ key: env.JWT_SECRET, algorithms: ['HS256'], issuer: 'nearwave', audience: 'nearwave-app' });
  }

  afterInit(server: Server) {
    this.realtime.attach(server);
    server.use((socket, next) => {
      void this.authenticate(socket as AppSocket)
        .then(() => next())
        .catch(() => next(new Error('unauthorized')));
    });
  }

  private async authenticate(socket: AppSocket) {
    const token: unknown = socket.handshake.auth?.token;
    if (typeof token !== 'string' || token.length > 4096) throw new Error('missing token');
    const claims = await this.verifier.verify(token);
    if (!claims.sub) throw new Error('no subject');
    const user = await this.prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, status: true, emailVerifiedAt: true, onboardedAt: true },
    });
    if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt || !user.onboardedAt) throw new Error('not allowed');
    socket.data.userId = user.id;
    socket.data.allowed = new Map();
    // Close the socket when its access token expires; the client reconnects with a fresh token.
    if (claims.exp) {
      const ms = claims.exp * 1000 - Date.now();
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, ms));
      socket.once('disconnect', () => clearTimeout(timer));
    }
  }

  async handleConnection(socket: AppSocket) {
    const userId = socket.data.userId;
    if (!userId) return socket.disconnect(true);
    await socket.join(userRoom(userId));
    try {
      if (await this.presence.connected(userId)) await this.broadcastPresence(userId, true);
    } catch (error) {
      this.logger.warn(`presence connect failed: ${String(error)}`);
    }
  }

  async handleDisconnect(socket: AppSocket) {
    const userId = socket.data.userId;
    if (!userId) return;
    try {
      if (await this.presence.disconnected(userId)) await this.broadcastPresence(userId, false);
    } catch (error) {
      this.logger.warn(`presence disconnect failed: ${String(error)}`);
    }
  }

  @SubscribeMessage('heartbeat')
  async heartbeat(@ConnectedSocket() socket: AppSocket) {
    await this.presence.heartbeat(socket.data.userId);
    return { ok: true };
  }

  @SubscribeMessage('typing')
  async typing(@ConnectedSocket() socket: AppSocket, @MessageBody() body: unknown) {
    const parsed = typingSchema.safeParse(body);
    if (!parsed.success) return { ok: false };
    const { conversationId, typing } = parsed.data;
    const userId = socket.data.userId;
    const partnerId = await this.allowedPartner(socket, conversationId);
    if (!partnerId) return { ok: false };
    this.realtime.toUser(partnerId, 'typing', { conversationId, userId, typing });
    return { ok: true };
  }

  /** The other member of a conversation the socket's user may write to, or null. */
  private async allowedPartner(socket: AppSocket, conversationId: string): Promise<string | null> {
    const userId = socket.data.userId;
    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    if (!members.some((m) => m.userId === userId)) return null;
    const partnerId = members.find((m) => m.userId !== userId)?.userId;
    if (!partnerId) return null;
    const checkedAt = socket.data.allowed.get(conversationId);
    if (checkedAt && Date.now() - checkedAt < MEMBERSHIP_CACHE_MS) return partnerId;
    if (await this.relations.isBlockedEitherWay(userId, partnerId)) return null;
    socket.data.allowed.set(conversationId, Date.now());
    return partnerId;
  }

  /** Tells the user's conversation partners, unless the user hides their online status. */
  private async broadcastPresence(userId: string, online: boolean) {
    const visible = await this.prisma.userPrivacySettings.findUnique({
      where: { userId },
      select: { showOnlineStatus: true },
    });
    if (!visible?.showOnlineStatus) return;
    const partners = await this.relations.conversationPartners(userId);
    this.realtime.toUsers(partners, 'presence', {
      userId,
      online,
      lastActiveAt: online ? null : new Date().toISOString(),
    });
  }
}
