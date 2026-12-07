import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { Tokens } from '@/api/types';

const ACCESS_KEY = 'nearwave.access';
const REFRESH_KEY = 'nearwave.refresh';

type Status = 'loading' | 'signedOut' | 'signedIn';

/**
 * The OS keychain/keystore on phones. The web build exists only for development previews and has no
 * keychain, so there the tokens live in the browser's storage for the session's lifetime.
 */
const vault =
  Platform.OS === 'web'
    ? {
        getItemAsync: async (key: string) => globalThis.localStorage?.getItem(key) ?? null,
        setItemAsync: async (key: string, value: string) => globalThis.localStorage?.setItem(key, value),
        deleteItemAsync: async (key: string) => globalThis.localStorage?.removeItem(key),
      }
    : SecureStore;

interface AuthState {
  status: Status;
  accessToken: string | null;
  refreshToken: string | null;
  hydrate: () => Promise<void>;
  setTokens: (tokens: Pick<Tokens, 'accessToken' | 'refreshToken'>) => Promise<void>;
  clear: () => Promise<void>;
}

/**
 * Session tokens. Kept in the OS keychain/keystore (SecureStore), never in AsyncStorage or logs.
 * The short-lived access token is also held in memory for requests.
 */
export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  accessToken: null,
  refreshToken: null,
  hydrate: async () => {
    try {
      const [accessToken, refreshToken] = await Promise.all([
        vault.getItemAsync(ACCESS_KEY),
        vault.getItemAsync(REFRESH_KEY),
      ]);
      set(refreshToken ? { status: 'signedIn', accessToken, refreshToken } : { status: 'signedOut', accessToken: null, refreshToken: null });
    } catch {
      set({ status: 'signedOut', accessToken: null, refreshToken: null });
    }
  },
  setTokens: async ({ accessToken, refreshToken }) => {
    await Promise.all([
      vault.setItemAsync(ACCESS_KEY, accessToken),
      vault.setItemAsync(REFRESH_KEY, refreshToken),
    ]);
    set({ status: 'signedIn', accessToken, refreshToken });
  },
  clear: async () => {
    await Promise.all([vault.deleteItemAsync(ACCESS_KEY), vault.deleteItemAsync(REFRESH_KEY)]);
    set({ status: 'signedOut', accessToken: null, refreshToken: null });
  },
}));
