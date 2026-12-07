import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { ApiError, api } from './client';
import { appendImage, keys } from './hooks';
import { markOpened } from './messageCache';
import type { AlbumPhoto, FeedScope, FlashPhoto, Moment, MomentComment, Page, SignalEntry, UserProfile } from './types';

// ─── Follows ────────────────────────────────────────────────────────────────

/** Follow or unfollow someone. The profile updates at once and rolls back if the request fails. */
export function useFollowToggle(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) => api<{ following: boolean }>(`/users/${userId}/follow`, { method: follow ? 'PUT' : 'DELETE' }),
    onMutate: async (follow) => {
      await qc.cancelQueries({ queryKey: keys.user(userId) });
      const previous = qc.getQueryData<UserProfile>(keys.user(userId));
      if (previous && previous.relationship.following !== follow) {
        qc.setQueryData<UserProfile>(keys.user(userId), {
          ...previous,
          relationship: { ...previous.relationship, following: follow },
          stats: { ...previous.stats, followers: Math.max(0, previous.stats.followers + (follow ? 1 : -1)) },
        });
      }
      return { previous };
    },
    onError: (_error, _follow, context) => {
      if (context?.previous) qc.setQueryData(keys.user(userId), context.previous);
    },
    onSettled: () => {
      for (const key of [keys.user(userId), keys.following, keys.me, keys.momentsAll, keys.nearbyAll]) {
        void qc.invalidateQueries({ queryKey: key });
      }
    },
  });
}

export const useFollowing = () => useQuery({ queryKey: keys.following, queryFn: () => api<SignalEntry[]>('/me/following') });
export const useFollowers = () => useQuery({ queryKey: keys.followers, queryFn: () => api<SignalEntry[]>('/me/followers') });

// ─── Photo album ────────────────────────────────────────────────────────────

export const useAlbum = () => useQuery({ queryKey: keys.album, queryFn: () => api<AlbumPhoto[]>('/me/photos') });

function useAlbumMutation<T>(fn: (input: T) => Promise<AlbumPhoto[]>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (album) => {
      qc.setQueryData(keys.album, album);
      void qc.invalidateQueries({ queryKey: keys.me });
      void qc.invalidateQueries({ queryKey: ['user'] });
    },
  });
}

export const useAddAlbumPhoto = () =>
  useAlbumMutation(async (uri: string) => {
    const form = new FormData();
    await appendImage(form, 'file', uri);
    return api<AlbumPhoto[]>('/me/photos', { method: 'POST', body: form });
  });
export const useDeleteAlbumPhoto = () => useAlbumMutation((id: string) => api<AlbumPhoto[]>(`/me/photos/${id}`, { method: 'DELETE' }));
export const useMakeMainPhoto = () => useAlbumMutation((id: string) => api<AlbumPhoto[]>(`/me/photos/${id}/main`, { method: 'POST' }));

// ─── Moments ────────────────────────────────────────────────────────────────

type MomentPages = InfiniteData<Page<Moment>, string | undefined>;

export function useMoments(scope: FeedScope, enabled = true) {
  return useInfiniteQuery({
    queryKey: keys.moments(scope),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<Page<Moment>>('/moments', { signal, query: { scope, before: pageParam, limit: 15 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 30_000,
  });
}

export function useUserMoments(userId: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: keys.userMoments(userId),
    enabled,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page<Moment>>(`/users/${userId}/moments`, { query: { before: pageParam, limit: 20 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useMoment(id: string) {
  return useQuery({ queryKey: keys.moment(id), queryFn: () => api<Moment>(`/moments/${id}`) });
}

/** Applies a change to one moment wherever it is cached: both feeds, profile lists and its own page. */
function patchMoment(qc: QueryClient, id: string, patch: (moment: Moment) => Moment) {
  qc.setQueriesData<MomentPages>({ queryKey: keys.momentsAll }, (data) =>
    data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((m) => (m.id === id ? patch(m) : m)) })) } : data,
  );
  qc.setQueryData<Moment>(keys.moment(id), (moment) => (moment ? patch(moment) : moment));
}

export function useLikeMoment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, like }: { id: string; like: boolean }) =>
      api<{ liked: boolean; likeCount: number }>(`/moments/${id}/like`, { method: like ? 'PUT' : 'DELETE' }),
    onMutate: ({ id, like }) =>
      patchMoment(qc, id, (m) => (m.likedByMe === like ? m : { ...m, likedByMe: like, likeCount: Math.max(0, m.likeCount + (like ? 1 : -1)) })),
    onSuccess: (result, { id }) => patchMoment(qc, id, (m) => ({ ...m, likedByMe: result.liked, likeCount: result.likeCount })),
    // Put the real numbers back.
    onError: (_error, { id }) => {
      void qc.invalidateQueries({ queryKey: keys.momentsAll });
      void qc.invalidateQueries({ queryKey: keys.moment(id) });
    },
  });
}

export function useCreateMoment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, photos }: { body: string; photos: string[] }) => {
      const form = new FormData();
      form.append('body', body);
      // In order: the server keeps the photos in the order they were attached.
      for (const uri of photos) await appendImage(form, 'photos', uri);
      return api<Moment>('/moments', { method: 'POST', body: form });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.momentsAll });
      void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useDeleteMoment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/moments/${id}`, { method: 'DELETE' }),
    onSuccess: (_result, id) => {
      qc.setQueriesData<MomentPages>({ queryKey: keys.momentsAll }, (data) =>
        data ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.filter((m) => m.id !== id) })) } : data,
      );
      qc.removeQueries({ queryKey: keys.moment(id) });
      void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useMomentComments(momentId: string) {
  return useInfiniteQuery({
    queryKey: keys.momentComments(momentId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page<MomentComment>>(`/moments/${momentId}/comments`, { query: { before: pageParam, limit: 30 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useAddComment(momentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => api<MomentComment>(`/moments/${momentId}/comments`, { method: 'POST', body: { body } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.momentComments(momentId) });
      patchMoment(qc, momentId, (m) => ({ ...m, commentCount: m.commentCount + 1 }));
    },
  });
}

export function useDeleteComment(momentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => api(`/moments/${momentId}/comments/${commentId}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.momentComments(momentId) });
      patchMoment(qc, momentId, (m) => ({ ...m, commentCount: Math.max(0, m.commentCount - 1) }));
    },
  });
}

// ─── Flash photos ───────────────────────────────────────────────────────────

/** Opens a flash photo: the server hands over the image once and deletes it. */
export function useOpenFlash(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api<FlashPhoto>(`/conversations/${conversationId}/messages/${messageId}/open`, { method: 'POST' }),
    onSettled: (_photo, error, messageId) => {
      // Opened now, or already opened elsewhere: either way it can't be opened again.
      if (!error || (error instanceof ApiError && error.status === 410)) markOpened(qc, conversationId, messageId);
    },
  });
}
