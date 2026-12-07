import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Platform } from 'react-native';
import { api } from './client';
import type {
  Account,
  AppNotification,
  Badges,
  BlockedEntry,
  ConversationDetail,
  ConversationSummary,
  Interest,
  Message,
  NearbyFilters,
  NearbyPage,
  Page,
  PrivacySettings,
  ProfileDetails,
  ReportReason,
  SignalEntry,
  Tokens,
  UserProfile,
} from './types';
import { useAuth } from '@/stores/auth';

export const keys = {
  me: ['me'] as const,
  privacy: ['privacy'] as const,
  interests: ['interests'] as const,
  nearby: (filters: NearbyFilters, q?: string) => ['nearby', filters, q ?? ''] as const,
  nearbyAll: ['nearby'] as const,
  user: (id: string) => ['user', id] as const,
  conversations: ['conversations'] as const,
  conversation: (id: string) => ['conversation', id] as const,
  messages: (id: string) => ['messages', id] as const,
  privatePhotos: ['private-photos'] as const,
  albumViewers: ['album-viewers'] as const,
  privateAlbum: (userId: string) => ['private-album', userId] as const,
  notifications: ['notifications'] as const,
  badges: ['badges'] as const,
  waves: ['waves'] as const,
  visitors: ['visitors'] as const,
  blocks: ['blocks'] as const,
  album: ['album'] as const,
  following: ['following'] as const,
  followers: ['followers'] as const,
  momentsAll: ['moments'] as const,
  moments: (scope: string) => ['moments', 'feed', scope] as const,
  userMoments: (userId: string) => ['moments', 'user', userId] as const,
  moment: (id: string) => ['moment', id] as const,
  momentComments: (id: string) => ['moment', id, 'comments'] as const,
};

/** A local image (from the picker) as a multipart part. */
/**
 * Adds a picked photo to a multipart form. Phones send React Native's `{ uri, name, type }` file
 * reference; a browser needs the bytes themselves, so on web the (blob: or data:) URI is read first.
 */
export async function appendImage(form: FormData, field: string, uri: string): Promise<void> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    form.append(field, new Blob([blob], { type: blob.type || 'image/jpeg' }), 'image.jpg');
    return;
  }
  form.append(field, { uri, name: 'image.jpg', type: 'image/jpeg' } as unknown as Blob);
}

// ─── Account & auth ─────────────────────────────────────────────────────────

export function useMe(enabled = true) {
  return useQuery({ queryKey: keys.me, queryFn: () => api<Account>('/me'), enabled, staleTime: 30_000 });
}

export function useSignIn() {
  return useMutation({
    mutationFn: (input: { email: string; password: string }) => api<Tokens>('/auth/login', { method: 'POST', body: input, anonymous: true }),
    onSuccess: (tokens) => useAuth.getState().setTokens(tokens),
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (input: { email: string; password: string; acceptTerms: true }) =>
      api<Tokens>('/auth/register', { method: 'POST', body: input, anonymous: true }),
    onSuccess: (tokens) => useAuth.getState().setTokens(tokens),
  });
}

export async function signOut(queryClient: ReturnType<typeof useQueryClient>) {
  const refreshToken = useAuth.getState().refreshToken;
  if (refreshToken) await api('/auth/logout', { method: 'POST', body: { refreshToken }, anonymous: true }).catch(() => undefined);
  await useAuth.getState().clear();
  queryClient.clear();
}

/** Invalidates the account after any onboarding step so the router moves on. */
function useAccountMutation<TInput, TResult = void>(fn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: keys.me }) });
}

export const useVerifyEmail = () => useAccountMutation((code: string) => api('/auth/email/verify', { method: 'POST', body: { code } }));
export const useResendCode = () => useMutation({ mutationFn: () => api('/auth/email/resend', { method: 'POST' }) });
export const useForgotPassword = () =>
  useMutation({ mutationFn: (email: string) => api('/auth/password/forgot', { method: 'POST', body: { email }, anonymous: true }) });
export const useResetPassword = () =>
  useMutation({
    mutationFn: (input: { email: string; code: string; password: string }) =>
      api('/auth/password/reset', { method: 'POST', body: input, anonymous: true }),
  });
export type ProfileInput = { displayName: string; bio: string; pronouns?: string | null; interestIds: number[] } & Partial<ProfileDetails>;

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileInput) => api('/me/profile', { method: 'PUT', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.me });
      // Your own profile preview shows the new details too.
      void qc.invalidateQueries({ queryKey: ['user'] });
    },
  });
}
export const useUploadPhoto = () =>
  useAccountMutation(async (uri: string) => {
    const form = new FormData();
    await appendImage(form, 'file', uri);
    return api<{ photoUrl: string }>('/me/photo', { method: 'POST', body: form });
  });
export const useSetBirthday = () =>
  useAccountMutation((dateOfBirth: string) => api<{ age: number }>('/me/date-of-birth', { method: 'POST', body: { dateOfBirth } }));
export const useCompleteOnboarding = () => useAccountMutation(() => api<Account>('/me/onboarding/complete', { method: 'POST' }));
export const useChangePassword = () =>
  useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) => api('/me/password', { method: 'PATCH', body: input }),
  });
export const useDeleteAccount = () => useMutation({ mutationFn: (password: string) => api('/me', { method: 'DELETE', body: { password } }) });

export function useInterests() {
  return useQuery({ queryKey: keys.interests, queryFn: () => api<Interest[]>('/interests'), staleTime: Infinity });
}

// ─── Location & privacy ─────────────────────────────────────────────────────

export function useUpdateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (coords: { latitude: number; longitude: number; accuracy?: number }) =>
      api<{ sharing: boolean; updatedAt: string }>('/me/location', { method: 'PUT', body: coords }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.me });
      void qc.invalidateQueries({ queryKey: keys.nearbyAll });
    },
  });
}

export function usePauseLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/me/location', { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: keys.me });
      void qc.invalidateQueries({ queryKey: keys.privacy });
      qc.removeQueries({ queryKey: keys.nearbyAll });
    },
  });
}

export function usePrivacy() {
  return useQuery({ queryKey: keys.privacy, queryFn: () => api<PrivacySettings>('/me/privacy') });
}

export function useUpdatePrivacy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<PrivacySettings>) => api<PrivacySettings>('/me/privacy', { method: 'PATCH', body: patch }),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: keys.privacy });
      const previous = qc.getQueryData<PrivacySettings>(keys.privacy);
      if (previous) qc.setQueryData(keys.privacy, { ...previous, ...patch });
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) qc.setQueryData(keys.privacy, context.previous);
    },
    onSuccess: (data) => {
      qc.setQueryData(keys.privacy, data);
      void qc.invalidateQueries({ queryKey: keys.nearbyAll });
    },
  });
}

// ─── Discovery ──────────────────────────────────────────────────────────────

const PAGE = 30;

export function useNearby(filters: NearbyFilters, options: { q?: string; enabled?: boolean } = {}) {
  const search = options.q?.trim();
  return useInfiniteQuery({
    queryKey: keys.nearby(filters, search),
    enabled: options.enabled ?? true,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      api<NearbyPage>(search ? '/discover/search' : '/nearby', {
        signal,
        query: {
          radiusKm: filters.radiusKm,
          sort: filters.sort,
          online: filters.online,
          recent: filters.recent,
          ageMin: filters.ageMin,
          ageMax: filters.ageMax,
          interest: filters.interest,
          following: filters.following || undefined,
          // Lists travel as comma-separated values; empty lists are left out.
          lookingFor: filters.lookingFor.join(','),
          position: filters.positions.join(','),
          bodyType: filters.bodyTypes.join(','),
          genderIdentity: filters.genderIdentities.join(','),
          orientation: filters.orientations.join(','),
          relationship: filters.relationshipStatuses.join(','),
          heightMin: filters.heightMin,
          heightMax: filters.heightMax,
          weightMin: filters.weightMin,
          weightMax: filters.weightMax,
          q: search,
          limit: PAGE,
          offset: pageParam,
        },
      }),
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 20_000,
  });
}

export function useUserProfile(id: string) {
  return useQuery({ queryKey: keys.user(id), queryFn: () => api<UserProfile>(`/users/${id}`) });
}

export function useWave(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ wavedAt: string }>(`/users/${userId}/wave`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.user(userId) }),
  });
}

export const useWaves = () => useQuery({ queryKey: keys.waves, queryFn: () => api<SignalEntry[]>('/me/waves') });
export const useVisitors = () => useQuery({ queryKey: keys.visitors, queryFn: () => api<SignalEntry[]>('/me/visitors'), retry: false });

// ─── Safety ─────────────────────────────────────────────────────────────────

export function useBlocks() {
  return useQuery({ queryKey: keys.blocks, queryFn: () => api<BlockedEntry[]>('/me/blocks') });
}

function invalidateSocial(qc: ReturnType<typeof useQueryClient>) {
  const affected = [keys.blocks, keys.nearbyAll, keys.conversations, keys.albumViewers, keys.badges, keys.momentsAll, keys.following, keys.followers];
  for (const key of affected) {
    void qc.invalidateQueries({ queryKey: key });
  }
}

export function useBlock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/users/${userId}/block`, { method: 'PUT' }),
    onSuccess: () => invalidateSocial(qc),
  });
}

export function useUnblock() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/users/${userId}/block`, { method: 'DELETE' }),
    onSuccess: () => invalidateSocial(qc),
  });
}

export function useReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; reason: ReportReason; details: string; alsoBlock: boolean; messageId?: string; momentId?: string }) =>
      api(`/users/${input.userId}/report`, {
        method: 'POST',
        body: { reason: input.reason, details: input.details, alsoBlock: input.alsoBlock, messageId: input.messageId, momentId: input.momentId },
      }),
    onSuccess: () => invalidateSocial(qc),
  });
}

// ─── Messaging ──────────────────────────────────────────────────────────────

/**
 * Opens the conversation with someone (creating it if there is none) and returns its id. There are
 * no message requests: whatever is sent next goes straight to them. The server still checks
 * blocks, their "who can message me" setting and the daily limit of new conversations.
 */
export function useOpenConversation() {
  return useMutation({
    mutationFn: (userId: string) => api<{ conversationId: string }>(`/users/${userId}/conversation`, { method: 'POST' }),
  });
}

export function useConversations() {
  return useInfiniteQuery({
    queryKey: keys.conversations,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page<ConversationSummary>>('/conversations', { query: { before: pageParam } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useConversation(id: string) {
  return useQuery({ queryKey: keys.conversation(id), queryFn: () => api<ConversationDetail>(`/conversations/${id}`) });
}

export type MessagePages = InfiniteData<Page<Message>, string | undefined>;

export function useMessages(id: string) {
  return useInfiniteQuery({
    queryKey: keys.messages(id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page<Message>>(`/conversations/${id}/messages`, { query: { before: pageParam, limit: 40 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useNotifications() {
  return useQuery({ queryKey: keys.notifications, queryFn: () => api<Page<AppNotification>>('/me/notifications') });
}

export function useBadges(enabled = true) {
  return useQuery({ queryKey: keys.badges, queryFn: () => api<Badges>('/me/badges'), enabled, refetchInterval: 60_000 });
}
