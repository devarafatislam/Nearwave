export const REASON_LABELS: Record<string, string> = {
  SPAM: 'Spam',
  HARASSMENT: 'Harassment',
  INAPPROPRIATE_CONTENT: 'Inappropriate content',
  FAKE_PROFILE: 'Fake profile',
  UNDERAGE: 'Possibly under 18',
  SCAM: 'Scam',
  OTHER: 'Other',
};

export const AUDIT_LABELS: Record<string, string> = {
  VIEW_USER: 'Opened account',
  VIEW_CONVERSATIONS: 'Listed chats',
  VIEW_CONVERSATION: 'Read a chat',
  SUSPEND: 'Suspended',
  BAN: 'Banned',
  REINSTATE: 'Reinstated',
  REMOVE_MEDIA: 'Removed media',
  RESOLVE_REPORT: 'Resolved a report',
};
