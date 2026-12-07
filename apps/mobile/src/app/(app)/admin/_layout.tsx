import { Redirect, Stack } from 'expo-router';
import { useMe } from '@/api/hooks';
import { colors } from '@/theme/tokens';

/**
 * The admin panel. Hidden from everyone but administrators; the API checks the ADMIN role on
 * every admin request anyway, so this redirect is only a convenience.
 */
export default function AdminLayout() {
  const me = useMe();
  if (me.data && me.data.role !== 'ADMIN') return <Redirect href="/nearby" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }} />;
}
