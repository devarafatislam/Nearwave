import { useCallback } from 'react';
import { useMutation, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { api } from './client';
import { appendImage, keys } from './hooks';
import { markMessage, upsertMessage } from './messageCache';
import type { Badges, ConversationSummary, Message, Page } from './types';
import { clientId as newClientId } from '@/lib/format';

export type Draft =
  | { kind: 'TEXT'; body: string }
  /** `viewOnce`: a flash photo the recipient can open a single time. */
  | { kind: 'IMAGE'; uri: string; width: number; height: number; viewOnce?: boolean };

/**
 * Sends a message optimistically: it appears at once, marked "sending", and is replaced by the
 * server's copy (matched by clientId) when the API or the socket confirms it. A failed send stays
 * in the list marked "failed" and can be retried with the same clientId, so a retry after a lost
 * response can never create a duplicate: the server treats (sender, clientId) as unique.
 */
export function useSendMessage(conversationId: string, myId: string | undefined) {
  const qc = useQueryClient();

  const deliver = useCallback(
    async (draft: Draft, cid: string) => {
      try {
        let message: Message;
        if (draft.kind === 'TEXT') {
          message = await api<Message>(`/conversations/${conversationId}/messages`, {
            method: 'POST',
            body: { body: draft.body, clientId: cid },
          });
        } else {
          const form = new FormData();
          form.append('clientId', cid);
          if (draft.viewOnce) form.append('viewOnce', 'true');
          await appendImage(form, 'file', draft.uri);
          message = await api<Message>(`/conversations/${conversationId}/images`, { method: 'POST', body: form });
        }
        upsertMessage(qc, message);
        void qc.invalidateQueries({ queryKey: keys.conversations });
      } catch (error) {
        markMessage(qc, conversationId, cid, 'failed');
        throw error;
      }
    },
    [conversationId, qc],
  );

  const send = useCallback(
    (draft: Draft) => {
      if (!myId) return Promise.resolve();
      const cid = newClientId();
      upsertMessage(qc, {
        id: `local-${cid}`,
        conversationId,
        senderId: myId,
        kind: draft.kind,
        body: draft.kind === 'TEXT' ? draft.body : null,
        clientId: cid,
        createdAt: new Date().toISOString(),
        // The sender's own copy of a flash photo stays on this phone only while it sends.
        image: draft.kind === 'IMAGE' ? { url: draft.uri, width: draft.width, height: draft.height } : null,
        viewOnce: draft.kind === 'IMAGE' && Boolean(draft.viewOnce),
        opened: false,
        pending: 'sending',
      });
      return deliver(draft, cid);
    },
    [conversationId, deliver, myId, qc],
  );

  /** Re-sends a failed message with its original clientId. */
  const retry = useCallback(
    (message: Message) => {
      if (!message.clientId) return Promise.resolve();
      markMessage(qc, conversationId, message.clientId, 'sending');
      const draft: Draft =
        message.kind === 'IMAGE' && message.image
          ? { kind: 'IMAGE', uri: message.image.url, width: message.image.width, height: message.image.height, viewOnce: message.viewOnce }
          : { kind: 'TEXT', body: message.body ?? '' };
      return deliver(draft, message.clientId);
    },
    [conversationId, deliver, qc],
  );

  /** Removes a failed message the user chose not to retry. */
  const discard = useCallback(
    (message: Message) => {
      qc.setQueryData<InfiniteData<Page<Message>, string | undefined>>(keys.messages(conversationId), (data) =>
        data
          ? { ...data, pages: data.pages.map((p) => ({ ...p, items: p.items.filter((m) => m.clientId !== message.clientId) })) }
          : data,
      );
    },
    [conversationId, qc],
  );

  return { send, retry, discard };
}

/** Marks a conversation read and clears its unread count locally right away. */
export function useMarkRead(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ readAt: string }>(`/conversations/${conversationId}/read`, { method: 'POST' }),
    onMutate: () => {
      let cleared = 0;
      qc.setQueryData<InfiniteData<Page<ConversationSummary>, string | undefined>>(keys.conversations, (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((p) => ({
                ...p,
                items: p.items.map((c) => {
                  if (c.id !== conversationId || c.unreadCount === 0) return c;
                  cleared = c.unreadCount;
                  return { ...c, unreadCount: 0 };
                }),
              })),
            }
          : data,
      );
      if (cleared) qc.setQueryData<Badges>(keys.badges, (b) => (b ? { ...b, messages: Math.max(0, b.messages - cleared) } : b));
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.badges }),
  });
}

export function useMarkNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/me/notifications/read', { method: 'POST', body: {} }),
    onSuccess: () => {
      qc.setQueryData<Badges>(keys.badges, (b) => (b ? { ...b, notifications: 0 } : b));
    },
  });
}

export function useSignOutEverywhere() {
  return useMutation({ mutationFn: () => api('/auth/logout-all', { method: 'POST' }) });
}
