import Constants from 'expo-constants';

/**
 * API base URL.
 * 1. EXPO_PUBLIC_API_URL when set (required for production builds).
 * 2. In development, the machine running the Expo dev server, port 3000, so a phone on the
 *    same Wi-Fi reaches the local API without configuration.
 */
function resolveApiUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, '');
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (__DEV__ && host) return `http://${host}:3000`;
  return 'http://localhost:3000';
}

export const API_URL = resolveApiUrl();
