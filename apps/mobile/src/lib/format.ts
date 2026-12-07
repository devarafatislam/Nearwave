const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "Online now" / "Active 5m ago" / "Active 3h ago" / "Active 2d ago" / null when hidden. */
export function activityLabel(online: boolean, lastActiveAt: string | null, now = Date.now()): string | null {
  if (online) return 'Online now';
  if (!lastActiveAt) return null;
  const diff = Math.max(0, now - new Date(lastActiveAt).getTime());
  if (diff < 10 * MINUTE) return 'Active just now';
  if (diff < HOUR) return `Active ${Math.round(diff / MINUTE)}m ago`;
  if (diff < DAY) return `Active ${Math.round(diff / HOUR)}h ago`;
  if (diff < 7 * DAY) return `Active ${Math.round(diff / DAY)}d ago`;
  return 'Active a while ago';
}

/** Compact relative time for lists: "now", "5m", "3h", "Tue", "12 Mar". */
export function shortTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const diff = now.getTime() - date.getTime();
  if (diff < MINUTE) return 'now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m`;
  if (diff < DAY && date.getDate() === now.getDate()) return `${Math.floor(diff / HOUR)}h`;
  if (diff < 7 * DAY) return date.toLocaleDateString(undefined, { weekday: 'short' });
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Day separator label in chats. */
export function dayLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / DAY);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Random id used to make message sends idempotent across retries. */
export function clientId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (bytes.every((b) => b === 0)) for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  return 'c' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function initials(name: string) {
  return name.trim().charAt(0).toUpperCase();
}

/** "just now" / "5m ago" / "3h ago" / "on Tue" / "on 12 Mar": for "updated …" lines. */
export function sinceLabel(iso: string, now = new Date()): string {
  const short = shortTime(iso, now);
  if (short === 'now') return 'just now';
  if (/^\d+[mh]$/.test(short)) return `${short} ago`;
  return `on ${short}`;
}
