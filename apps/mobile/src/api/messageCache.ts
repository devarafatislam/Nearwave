import type { QueryClient } from '@tanstack/react-query';
import { keys, type MessagePages } from './hooks';
import type { Message } from './types';

/**
 * Puts a message into the conversation's cached pages (newest first), replacing an optimistic
 * copy with the same clientId or an existing copy with the same id. Never duplicates.
 */
export function upsertMessage(qc: QueryClient, message: Message) {
  qc.setQueryData<MessagePages>(keys.messages(message.conversationId), (data) => {
    if (!data) return data;
    const pages = data.pages.map((page) => ({ ...page, items: [...page.items] }));
    for (const page of pages) {
      const index = page.items.findIndex(
        (m) => m.id === message.id || (message.clientId !== null && m.clientId === message.clientId),
      );
      if (index !== -1) {
        page.items[index] = message;
        return { ...data, pages };
      }
    }
    const first = pages[0];
    if (first) first.items.unshift(message);
    return { ...data, pages };
  });
}

export function markMessage(qc: QueryClient, conversationId: string, clientId: string, pending: Message['pending']) {
  qc.setQueryData<MessagePages>(keys.messages(conversationId), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((m) => (m.clientId === clientId ? { ...m, pending } : m)),
          })),
        }
      : data,
  );
}

/** A flash photo was opened (here, on another device, or by the recipient): it can't be shown again. */
export function markOpened(qc: QueryClient, conversationId: string, messageId: string) {
  qc.setQueryData<MessagePages>(keys.messages(conversationId), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            items: page.items.map((m) => (m.id === messageId ? { ...m, opened: true } : m)),
          })),
        }
      : data,
  );
}
