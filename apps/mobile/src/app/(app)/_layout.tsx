import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { BrandMark } from '@/components/ui';
import { useMe } from '@/api/hooks';
import { useRealtime } from '@/api/realtime';
import { destinationFor } from '@/features/gate';
import { useLocationSync } from '@/features/location';
import { registerForPush, useNotificationRouting } from '@/features/push';
import { useAuth } from '@/stores/auth';
import { colors } from '@/theme/tokens';

/**
 * The signed-in app. Only an active, verified, fully onboarded account gets past this layout
 * (the API enforces the same rules on every request). Live connections start here, and only here:
 * the socket, foreground location updates (when sharing is on) and notification routing.
 */
export default function AppLayout() {
  const status = useAuth((s) => s.status);
  const me = useMe(status === 'signedIn');
  const account = me.data;
  const allowed = status === 'signedIn' && destinationFor(account) === '/nearby';

  useRealtime(allowed);
  useLocationSync(allowed && Boolean(account?.locationSharing));
  useNotificationRouting(allowed);

  useEffect(() => {
    // Refresh this device's push token (tokens rotate). Never prompts here.
    if (allowed) void registerForPush({ prompt: false });
  }, [allowed]);

  if (status !== 'signedIn') return <Redirect href="/" />;
  if (!account) {
    if (me.isError) return <Redirect href="/" />;
    return (
      <View style={styles.center}>
        <BrandMark size={64} />
      </View>
    );
  }
  const destination = destinationFor(account);
  if (destination !== '/nearby') return <Redirect href={destination ?? '/'} />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }}>
      <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="user/[id]" />
      <Stack.Screen name="filters" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="report/[id]" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="moments/new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
