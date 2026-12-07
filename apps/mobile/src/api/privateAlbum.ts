import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { appendImage, keys } from './hooks';
import type { AlbumAccess, AlbumViewers, PrivateAlbum, PrivatePhoto, UserProfile } from './types';

/** Private photo links expire after 10 minutes: refetch well before that. */
const LINK_STALE_MS = 4 * 60_000;

// ─── Your own private album ────────────────────────────────────────────────

export const usePrivatePhotos = () =>
  useQuery({ queryKey: keys.privatePhotos, queryFn: () => api<PrivatePhoto[]>('/me/private-photos'), staleTime: LINK_STALE_MS });

function usePhotosMutation<T>(fn: (input: T) => Promise<PrivatePhoto[]>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (photos) => {
      qc.setQueryData(keys.privatePhotos, photos);
      void qc.invalidateQueries({ queryKey: keys.me });
    },
  });
}

/** Uploads photos one after another; the list in the cache updates after each one. */
export const useAddPrivatePhotos = () =>
  usePhotosMutation(async (uris: string[]) => {
    let photos: PrivatePhoto[] = [];
    for (const uri of uris) {
      const form = new FormData();
      await appendImage(form, 'file', uri);
      photos = await api<PrivatePhoto[]>('/me/private-photos', { method: 'POST', body: form });
    }
    return photos;
  });

export const useDeletePrivatePhoto = () => usePhotosMutation((id: string) => api<PrivatePhoto[]>(`/me/private-photos/${id}`, { method: 'DELETE' }));

export const useReorderPrivatePhotos = () =>
  usePhotosMutation((ids: string[]) => api<PrivatePhoto[]>('/me/private-photos/order', { method: 'PUT', body: { ids } }));

/** Who asked to see your private album, and who can see it. */
export const useAlbumViewers = () => useQuery({ queryKey: keys.albumViewers, queryFn: () => api<AlbumViewers>('/me/private-album/viewers') });

function useViewerMutation(fn: (userId: string) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.albumViewers });
      void qc.invalidateQueries({ queryKey: keys.badges });
    },
  });
}

/** Approves a request, or shares your private album with someone who didn't ask. */
export const useGrantAlbum = () => useViewerMutation((userId) => api(`/me/private-album/viewers/${userId}`, { method: 'POST' }));

/** Declines a request, or takes access back. */
export const useRevokeAlbum = () => useViewerMutation((userId) => api(`/me/private-album/viewers/${userId}`, { method: 'DELETE' }));

// ─── Someone else's private album ──────────────────────────────────────────

/** The album with real links: only worth fetching once access is granted. */
export const usePrivateAlbum = (userId: string, enabled: boolean) =>
  useQuery({
    queryKey: keys.privateAlbum(userId),
    queryFn: () => api<PrivateAlbum>(`/users/${userId}/private-album`),
    enabled,
    staleTime: LINK_STALE_MS,
  });

export function useRequestAlbum(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ access: AlbumAccess }>(`/users/${userId}/private-album/request`, { method: 'POST' }),
    onSuccess: ({ access }) => {
      qc.setQueryData<UserProfile>(keys.user(userId), (p) => (p ? { ...p, privateAlbum: { ...p.privateAlbum, access } } : p));
      if (access === 'granted') void qc.invalidateQueries({ queryKey: keys.privateAlbum(userId) });
    },
  });
}
