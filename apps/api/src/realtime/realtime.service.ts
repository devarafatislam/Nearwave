import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

/** Server → client events. The mobile app mirrors this map in `src/api/realtime.ts`. */
export interface ServerEvents {
  'message:new': { conversationId: string; message: unknown };
  'message:opened': { conversationId: string; messageId: string; openedAt: string };
  'conversation:read': { conversationId: string; userId: string; readAt: string };
  'conversation:removed': { conversationId: string };
  /** Someone asked to see your private album. */
  'album:request': { fromUserId: string };
  /** Your access to someone's private album changed. */
  'album:access': { ownerId: string; access: 'none' | 'granted' };
  typing: { conversationId: string; userId: string; typing: boolean };
  presence: { userId: string; online: boolean; lastActiveAt: string | null };
  'notification:new': { notification: unknown; unreadCount: number };
  'wave:new': { fromUserId: string };
  'session:ended': { reason: string };
}

/** Thin emitter over the Socket.IO server. Every user's sockets join the room `user:<id>`. */
@Injectable()
export class RealtimeService {
  private server?: Server;

  attach(server: Server) {
    this.server = server;
  }

  toUser<E extends keyof ServerEvents>(userId: string, event: E, payload: ServerEvents[E]) {
    this.server?.to(userRoom(userId)).emit(event, payload);
  }

  toUsers<E extends keyof ServerEvents>(userIds: readonly string[], event: E, payload: ServerEvents[E]) {
    if (userIds.length === 0) return;
    this.server?.to(userIds.map(userRoom)).emit(event, payload);
  }

  /** Ends a user's live connections (account deleted, suspended, or all sessions revoked). */
  disconnectUser(userId: string, reason: string) {
    if (!this.server) return;
    this.server.to(userRoom(userId)).emit('session:ended', { reason });
    this.server.in(userRoom(userId)).disconnectSockets(true);
  }
}

export function userRoom(userId: string) {
  return `user:${userId}`;
}
