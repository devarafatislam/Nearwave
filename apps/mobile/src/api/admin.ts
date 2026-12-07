import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Page, ReportReason } from './types';

// ─── Types (the admin API's responses) ─────────────────────────────────────

export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED';
export type ReportStatus = 'OPEN' | 'ACTIONED' | 'DISMISSED';
export type ReportAction = 'DISMISS' | 'WARN' | 'SUSPEND' | 'BAN' | 'REINSTATE';
export type MediaKind = 'profile-photo' | 'photo' | 'private-photo' | 'moment';

export interface AdminStats {
  users: number;
  newToday: number;
  activeToday: number;
  suspended: number;
  banned: number;
  openReports: number;
  privatePhotos: number;
}

export interface AdminReport {
  id: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  createdAt: string;
  resolutionNote: string | null;
  reporter: { id: string; email: string; displayName: string | null };
  reported: {
    id: string;
    email: string;
    status: AccountStatus;
    suspendedUntil: string | null;
    createdAt: string;
    displayName: string | null;
    bio: string;
    photoUrl: string | null;
    reportsAgainst: number;
  };
  message: { id: string; kind: string; body: string | null; viewOnce: boolean; createdAt: string; imageUrl: string | null } | null;
  moment: { id: string | null; body: string; photos: string[] } | null;
}

export interface AdminUserRow {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN';
  status: AccountStatus;
  suspendedUntil: string | null;
  displayName: string | null;
  photoUrl: string | null;
  reportsAgainst: number;
  createdAt: string;
  lastActiveAt: string;
}

export interface AdminUserReport {
  id: string;
  reason: ReportReason;
  details: string;
  status: ReportStatus;
  messageId: string | null;
  momentId: string | null;
  resolutionNote: string | null;
  createdAt: string;
  reporter: { id: string; email: string; displayName: string | null };
  reported: { id: string; email: string; displayName: string | null };
}

export interface AuditEntry {
  id: string;
  adminId: string;
  adminEmail: string | null;
  action: string;
  targetUserId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AdminUserDetail {
  account: {
    id: string;
    email: string;
    role: 'USER' | 'ADMIN';
    status: AccountStatus;
    suspendedUntil: string | null;
    emailVerifiedAt: string | null;
    verifiedAt: string | null;
    dateOfBirth: string | null;
    age: number | null;
    ageVerification: string | null;
    termsAcceptedAt: string | null;
    termsVersion: string | null;
    onboardedAt: string | null;
    lastActiveAt: string;
    createdAt: string;
    activeSessions: number;
    devices: { platform: string; createdAt: string; lastSeenAt: string }[];
  };
  profile: {
    displayName: string;
    bio: string;
    pronouns: string | null;
    photoUrl: string | null;
    photoTint: string | null;
    details: Record<string, unknown>;
    interests: string[];
  } | null;
  photos: { id: string; url: string }[];
  privatePhotos: { id: string; url: string; createdAt: string }[];
  moments: { id: string; body: string; createdAt: string; photos: string[]; likes: number; comments: number }[];
  privacy: Record<string, boolean | string> | null;
  location: { sharing: boolean; updatedAt: string | null };
  counts: Record<string, number>;
  reportsAgainst: AdminUserReport[];
  reportsMade: AdminUserReport[];
  audit: AuditEntry[];
}

export interface AdminConversation {
  id: string;
  messages: number;
  lastMessageAt: string;
  createdAt: string;
  partner: { id: string; email: string; status: AccountStatus; displayName: string | null } | null;
}

export interface AdminMessage {
  id: string;
  senderId: string;
  kind: string;
  body: string | null;
  viewOnce: boolean;
  openedAt: string | null;
  createdAt: string;
  image: { url: string; width: number; height: number } | null;
}

export interface AdminMessagesPage extends Page<AdminMessage> {
  members: { id: string; email: string; displayName: string | null }[];
}

// ─── Queries ───────────────────────────────────────────────────────────────

const adminKeys = {
  all: ['admin'] as const,
  stats: ['admin', 'stats'] as const,
  reports: (status: ReportStatus) => ['admin', 'reports', status] as const,
  users: (q: string, status: AccountStatus | null) => ['admin', 'users', q, status] as const,
  user: (id: string) => ['admin', 'user', id] as const,
  conversations: (userId: string) => ['admin', 'conversations', userId] as const,
  messages: (conversationId: string) => ['admin', 'messages', conversationId] as const,
  audit: (userId: string | null) => ['admin', 'audit', userId] as const,
};

/** Admin data holds signed links that expire in 10 minutes and changes under moderation: keep it fresh. */
const FRESH_MS = 60_000;

export const useAdminStats = () => useQuery({ queryKey: adminKeys.stats, queryFn: () => api<AdminStats>('/admin/stats'), staleTime: FRESH_MS });

export const useAdminReports = (status: ReportStatus) =>
  useQuery({
    queryKey: adminKeys.reports(status),
    queryFn: () => api<AdminReport[]>('/admin/reports', { query: { status, limit: 100 } }),
    staleTime: FRESH_MS,
  });

export const useAdminUsers = (q: string, status: AccountStatus | null) =>
  useInfiniteQuery({
    queryKey: adminKeys.users(q, status),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      api<Page<AdminUserRow>>('/admin/users', { signal, query: { q: q || undefined, status: status ?? undefined, before: pageParam, limit: 30 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: FRESH_MS,
  });

/** Every open of a member's detail is recorded in the audit trail on the server. */
export const useAdminUser = (id: string) =>
  useQuery({ queryKey: adminKeys.user(id), queryFn: () => api<AdminUserDetail>(`/admin/users/${id}`), staleTime: FRESH_MS });

export const useAdminConversations = (userId: string) =>
  useQuery({ queryKey: adminKeys.conversations(userId), queryFn: () => api<AdminConversation[]>(`/admin/users/${userId}/conversations`), staleTime: FRESH_MS });

export const useAdminMessages = (conversationId: string) =>
  useInfiniteQuery({
    queryKey: adminKeys.messages(conversationId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<AdminMessagesPage>(`/admin/conversations/${conversationId}/messages`, { query: { before: pageParam, limit: 50 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: FRESH_MS,
  });

export const useAdminAudit = (userId: string | null) =>
  useInfiniteQuery({
    queryKey: adminKeys.audit(userId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => api<Page<AuditEntry>>('/admin/audit', { query: { userId: userId ?? undefined, before: pageParam, limit: 50 } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: FRESH_MS,
  });

// ─── Actions ───────────────────────────────────────────────────────────────

function useAdminMutation<T>(fn: (input: T) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // Any action can change counts, statuses, the queue and the audit trail.
    onSuccess: () => void qc.invalidateQueries({ queryKey: adminKeys.all }),
  });
}

export const useResolveReport = () =>
  useAdminMutation((input: { reportId: string; action: ReportAction; note: string; days?: number }) =>
    api(`/admin/reports/${input.reportId}/resolve`, { method: 'POST', body: { action: input.action, note: input.note, ...(input.days ? { days: input.days } : {}) } }),
  );

export type AccountAction = { kind: 'suspend'; days?: number } | { kind: 'ban' } | { kind: 'reinstate' };

export const useAccountAction = () =>
  useAdminMutation((input: { userId: string; action: AccountAction; reason: string }) => {
    const { action } = input;
    const body = action.kind === 'suspend' && action.days ? { days: action.days, reason: input.reason } : { reason: input.reason };
    return api(`/admin/users/${input.userId}/${action.kind}`, { method: 'POST', body });
  });

export const useRemoveMedia = () =>
  useAdminMutation((input: { userId: string; kind: MediaKind; mediaId: string; reason: string }) =>
    api(`/admin/users/${input.userId}/media/${input.kind}/${input.mediaId}`, { method: 'DELETE', body: { reason: input.reason } }),
  );
