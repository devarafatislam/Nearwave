import { API_URL } from './config';
import type { Tokens } from './types';
import { useAuth } from '@/stores/auth';

/** An error the API raised on purpose (stable `code`), or a network failure (`code: 'network'`). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

type Body = Record<string, unknown> | FormData | undefined;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: Body;
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Skip the bearer token (sign-in, sign-up, refresh). */
  anonymous?: boolean;
  signal?: AbortSignal;
}

let refreshing: Promise<boolean> | null = null;

/**
 * Exchanges the refresh token for a new pair. Single-flight: concurrent 401s share one refresh,
 * because the server treats a reused refresh token as theft and revokes the whole session.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const refreshToken = useAuth.getState().refreshToken;
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        if (res.status === 401) await useAuth.getState().clear();
        return false;
      }
      const tokens = (await res.json()) as Tokens;
      await useAuth.getState().setTokens(tokens);
      return true;
    } catch {
      return false; // offline: keep the session, try again later
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const send = async () => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const token = useAuth.getState().accessToken;
    if (!options.anonymous && token) headers.Authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (options.body instanceof FormData) body = options.body;
    else if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }
    // Built by hand: React Native's URL polyfill is incomplete.
    const query = Object.entries(options.query ?? {})
      .filter(([, value]) => value !== undefined && value !== null && value !== '')
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join('&');
    const url = API_URL + path + (query ? `?${query}` : '');
    return fetch(url, { method: options.method ?? 'GET', headers, body, signal: options.signal });
  };

  let res: Response;
  try {
    res = await send();
    if (res.status === 401 && !options.anonymous && (await refreshSession())) res = await send();
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'network', 'You appear to be offline. Check your connection and try again.');
  }

  if (res.status === 204 || res.status === 202) {
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  const payload = (await res.json().catch(() => null)) as
    | { errorCode?: string; message?: string | string[]; details?: Record<string, unknown> }
    | null;
  if (!res.ok) {
    const message = Array.isArray(payload?.message)
      ? cleanValidation(payload.message[0] ?? 'Something went wrong')
      : (payload?.message ?? 'Something went wrong. Please try again.');
    throw new ApiError(res.status, payload?.errorCode ?? (res.status === 429 ? 'rate_limited' : 'error'), message, payload?.details);
  }
  return payload as T;
}

/** "password: Use at least 8 characters" → "Use at least 8 characters". */
function cleanValidation(message: string) {
  const index = message.indexOf(': ');
  return index > 0 && index < 30 ? message.slice(index + 2) : message;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'rate_limited') return 'Slow down a little and try again in a moment.';
    return error.message;
  }
  return 'Something went wrong. Please try again.';
}
