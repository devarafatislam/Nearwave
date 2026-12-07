import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/stores/auth';
import { colors } from '@/theme/tokens';

export default function AuthLayout() {
  const status = useAuth((s) => s.status);
  if (status === 'signedIn') return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }} />;
}
