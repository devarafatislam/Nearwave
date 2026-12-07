import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { API_URL } from './config';
import { refreshSession } from './client';
import { keys } from './hooks';
import { markOpened, upsertMessage } from './messageCache';
import type { ConversationDetail, Message } from './types';
import { useAuth } from '@/stores/auth';

interface ServerEvents {
  'message:new': (e: { conversationId: string; message: Message }) => void;
  'message:opened': (e: { conversationId: string; messageId: string; openedAt: string }) => void;
  'conversation:read': (e: { conversationId: string; userId: string; readAt: string }) => void;
  'conversation:removed': (e: { conversationId: string }) => void;
  'album:request': (e: { fromUserId: string }) => void;
  'album:access': (e: { ownerId: string; access: 'none' | 'granted' }) => void;
  typing: (e: { conversationId: string; userId: string; typing: boolean }) => void;
  presence: (e: { userId: string; online: boolean; lastActiveAt: string | null }) => void;
  'notification:new': (e: { unreadCount: number }) => void;
  'wave:new': (e: { fromUserId: string }) => void;
  'session:ended': (e: { reason: string }) => void;
}

interface ClientEvents {
  heartbeat: () => void;
  typing: (e: { conversationId: string; typing: boolean }) => void;
}

/** Live, in-memory state the socket feeds: who is typing, who just came on/offline. */
interface LiveState {
  connected: boolean;
  typing: Record<string, number>; // conversationId → expiry (ms)
  presence: Record<string, boolean>; // userId → online (overrides cached cards)
}

export const useLive = create<LiveState>(() => ({ connected: false, typing: {}, presence: {} }));

let socket: Socket<ServerEvents, ClientEvents> | null = null;

export function sendTyping(conversationId: string, typing: boolean) {
  socket?.emit('typing', { conversationId, typing });
}

/** Mounted once inside the signed-in, onboarded part of the app. */
export function useRealtime(enabled: boolean) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    const s: Socket<ServerEvents, ClientEvents> = io(API_URL, {
      transports: ['websocket'],
      // A function: every (re)connect sends the CURRENT access token.
      auth: (cb) => cb({ token: useAuth.getState().accessToken }),
      reconnectionDelay: 1_000,
      reconnectionDelayMax: 15_000,
    });
    socket = s;

    s.on('connect', () => useLive.setState({ connected: true }));
    s.on('disconnect', (reason) => {
      useLive.setState({ connected: false });
      // The server closes the socket when the access token expires: refresh, then reconnect.
      if (reason === 'io server disconnect') void refreshSession().then((ok) => ok && s.connect());
    });
    s.on('connect_error', (error) => {
      if (error.message === 'unauthorized') void refreshSession().then((ok) => ok && s.connect());
    });

    s.on('message:new', ({ conversationId, message }) => {
      upsertMessage(qc, message);
      void qc.invalidateQueries({ queryKey: keys.conversations });
      void qc.invalidateQueries({ queryKey: keys.badges });
      useLive.setState((st) => {
        const typing = { ...st.typing };
        delete typing[conversationId];
        return { typing };
      });
    });
    s.on('message:opened', ({ conversationId, messageId }) => markOpened(qc, conversationId, messageId));
    s.on('conversation:read', ({ conversationId, readAt }) => {
      qc.setQueryData<ConversationDetail>(keys.conversation(conversationId), (d) => (d ? { ...d, partnerLastReadAt: readAt } : d));
    });
    s.on('conversation:removed', ({ conversationId }) => {
      void qc.invalidateQueries({ queryKey: keys.conversations });
      qc.removeQueries({ queryKey: keys.conversation(conversationId) });
    });
    // Someone asked to see my private photos.
    s.on('album:request', () => {
      void qc.invalidateQueries({ queryKey: keys.albumViewers });
      void qc.invalidateQueries({ queryKey: keys.badges });
    });
    // Someone shared (or took back) their private photos: refresh their profile if it's open.
    s.on('album:access', ({ ownerId, access }) => {
      void qc.invalidateQueries({ queryKey: keys.user(ownerId) });
      if (access === 'granted') void qc.invalidateQueries({ queryKey: keys.privateAlbum(ownerId) });
      else qc.removeQueries({ queryKey: keys.privateAlbum(ownerId) });
    });
    const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
    const clearTyping = (conversationId: string) => {
      clearTimeout(typingTimers.get(conversationId));
      typingTimers.delete(conversationId);
      useLive.setState((st) => {
        if (!(conversationId in st.typing)) return st;
        const next = { ...st.typing };
        delete next[conversationId];
        return { typing: next };
      });
    };
    s.on('typing', ({ conversationId, typing }) => {
      if (!typing) return clearTyping(conversationId);
      useLive.setState((st) => ({ typing: { ...st.typing, [conversationId]: Date.now() + 6_000 } }));
      // If the "stopped typing" event is lost (app closed, network), expire the indicator anyway.
      clearTimeout(typingTimers.get(conversationId));
      typingTimers.set(conversationId, setTimeout(() => clearTyping(conversationId), 6_000));
    });
    s.on('presence', ({ userId, online }) => useLive.setState((st) => ({ presence: { ...st.presence, [userId]: online } })));
    s.on('notification:new', () => {
      void qc.invalidateQueries({ queryKey: keys.notifications });
      void qc.invalidateQueries({ queryKey: keys.badges });
    });
    s.on('wave:new', () => {
      void qc.invalidateQueries({ queryKey: keys.waves });
      void qc.invalidateQueries({ queryKey: keys.badges });
    });
    s.on('session:ended', () => {
      void useAuth.getState().clear();
      qc.clear();
    });

    const heartbeat = setInterval(() => s.connected && s.emit('heartbeat'), 30_000);
    // Online only while the app is actually open: no background presence.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') s.connect();
      else s.disconnect();
    });

    return () => {
      clearInterval(heartbeat);
      typingTimers.forEach((timer) => clearTimeout(timer));
      sub.remove();
      s.removeAllListeners();
      s.disconnect();
      socket = null;
      useLive.setState({ connected: false, typing: {}, presence: {} });
    };
  }, [enabled, qc]);
}

/** Whether the other person in a conversation is typing right now. */
export function useIsTyping(conversationId: string) {
  return useLive((s) => (s.typing[conversationId] ?? 0) > Date.now());
}

/** Live online status, falling back to what the last API response said. */
export function useOnline(userId: string | undefined, fallback: boolean) {
  return useLive((s) => (userId && userId in s.presence ? Boolean(s.presence[userId]) : fallback));
}
