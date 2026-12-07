import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { api } from '@/api/client';

/** Push exists only in the phone apps; the web build relies on the live socket and the inbox. */
const PUSH_SUPPORTED = Platform.OS === 'ios' || Platform.OS === 'android';

if (PUSH_SUPPORTED) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      // While the app is open, the in-app UI (badges, live chat) already shows it.
      shouldShowBanner: false,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });
}

/**
 * Registers this device's native push token (FCM on Android, APNs on iOS) with the API.
 * Remote push needs a development or store build: Expo Go on Android doesn't support it,
 * so failures here are expected in Expo Go and silently ignored.
 */
export async function registerForPush({ prompt = true }: { prompt?: boolean } = {}): Promise<void> {
  if (!PUSH_SUPPORTED || !Device.isDevice) return;
  try {
    if (Platform.OS === 'android') {
      // Android 13+: the channel must exist before asking, or the prompt never appears.
      await Notifications.setNotificationChannelAsync('messages', {
        name: 'Messages',
        importance: AndroidImportance.HIGH,
        lightColor: '#FF3D7F',
      });
    }
    const current = await Notifications.getPermissionsAsync();
    // On app start we only refresh the token; the permission prompt is shown once, at onboarding.
    const granted = current.granted || (prompt && (await Notifications.requestPermissionsAsync()).granted);
    if (!granted) return;
    const token = await Notifications.getDevicePushTokenAsync();
    await api('/me/devices', {
      method: 'PUT',
      body: { token: String(token.data), platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID' },
    });
  } catch {
    // Not available here (Expo Go, simulator, no Google Play services).
  }
}

/** Opens the right screen when a notification is tapped. */
export function useNotificationRouting(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !PUSH_SUPPORTED) return;
    const open = (data: Record<string, unknown>) => {
      if (typeof data.conversationId === 'string') router.push(`/chat/${data.conversationId}`);
      else if (typeof data.momentId === 'string') router.push(`/moments/${data.momentId}`);
      else if (data.type === 'ALBUM_ACCESS_REQUEST') router.push('/private-album/access');
      else if (typeof data.userId === 'string') router.push(`/user/${data.userId}`);
      else router.push('/notifications');
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) {
      // Clear it, or the same notification would be opened again on every launch.
      Notifications.clearLastNotificationResponse();
      open(last.notification.request.content.data ?? {});
    }
    const sub = Notifications.addNotificationResponseReceivedListener((response) => open(response.notification.request.content.data ?? {}));
    return () => sub.remove();
  }, [enabled]);
}
