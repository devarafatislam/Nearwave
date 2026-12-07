import { useEffect } from 'react';
import { Platform } from 'react-native';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';

/**
 * Blocks screenshots and screen recording while the calling screen is mounted, where the phone
 * allows it. A no-op on the web, where browsers offer no such control (and the module throws).
 */
export function usePreventScreenCapture(key: string): void {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    preventScreenCaptureAsync(key).catch(() => {});
    return () => {
      allowScreenCaptureAsync(key).catch(() => {});
    };
  }, [key]);
}
