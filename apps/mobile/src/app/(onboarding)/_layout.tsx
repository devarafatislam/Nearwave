import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/stores/auth';
import { useMe } from '@/api/hooks';
import { colors } from '@/theme/tokens';

export default function OnboardingLayout() {
  const status = useAuth((s) => s.status);
  const me = useMe(status === 'signedIn');
  if (status !== 'signedIn') return <Redirect href="/welcome" />;
  if (me.data && (me.data.onboarded || me.data.status !== 'ACTIVE')) return <Redirect href="/" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right', gestureEnabled: false }} />;
}
