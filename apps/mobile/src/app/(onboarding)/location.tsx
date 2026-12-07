import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { EyeOff, MapPinned, PauseCircle, Ruler } from 'lucide-react-native';
import { Button, Text, toast } from '@/components/ui';
import { OnboardingShell } from '@/components/forms/OnboardingShell';
import { Ripple } from '@/components/brand/Ripple';
import { useCompleteOnboarding, useUpdateLocation } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { currentPosition, openSystemSettings, requestLocationPermission, type LocationAvailability } from '@/features/location';
import { registerForPush } from '@/features/push';
import { colors, radii, spacing } from '@/theme/tokens';

const PROMISES = [
  { icon: Ruler, text: 'Others see a rounded distance like “3 km”, never your position.' },
  { icon: EyeOff, text: 'Only while the app is open. Never in the background.' },
  { icon: PauseCircle, text: 'Pause sharing or hide from Nearby whenever you like.' },
];

export default function LocationStep() {
  const [state, setState] = useState<LocationAvailability | null>(null);
  const [busy, setBusy] = useState(false);
  const update = useUpdateLocation();
  const complete = useCompleteOnboarding();

  const finish = async () => {
    await complete.mutateAsync();
    void registerForPush();
    router.replace('/nearby');
  };

  const enable = async () => {
    setBusy(true);
    try {
      const result = await requestLocationPermission();
      setState(result);
      if (result !== 'granted') return;
      const position = await currentPosition();
      await update.mutateAsync(position);
      await finish();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const blocked = state === 'blocked' || state === 'services_off';

  return (
    <OnboardingShell
      step={5}
      title="See who’s nearby"
      subtitle="Nearwave shows you people around you, and shows you to them. That needs your location while you use the app."
      scroll
      footer={
        <View style={{ gap: spacing.sm }}>
          {blocked ? (
            <Button title="Open settings" onPress={openSystemSettings} />
          ) : (
            <Button title="Enable location" icon={<MapPinned size={18} color="#fff" />} onPress={() => void enable()} loading={busy} />
          )}
          <Button title="Not now" variant="ghost" size="md" onPress={() => void finish()} loading={complete.isPending && !busy} />
        </View>
      }
    >
      <View style={styles.art}>
        <Ripple size={210} />
      </View>
      {state === 'denied' || blocked ? (
        <View style={styles.warning} accessibilityLiveRegion="polite">
          <Text variant="callout">
            {state === 'services_off'
              ? 'Location services are turned off on this phone. Turn them on in Settings to see people nearby.'
              : state === 'blocked'
                ? 'Location access is off for Nearwave. You can allow “While using the app” in Settings.'
                : 'No problem. Nearby needs location to work, so you can turn it on later from the Nearby tab.'}
          </Text>
        </View>
      ) : null}
      <View style={styles.list}>
        {PROMISES.map(({ icon: Icon, text }) => (
          <View key={text} style={styles.item}>
            <View style={styles.icon}>
              <Icon size={18} color={colors.text} />
            </View>
            <Text variant="callout" tone="secondary" style={{ flex: 1 }}>
              {text}
            </Text>
          </View>
        ))}
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  art: { alignItems: 'center', marginTop: -spacing.lg, marginBottom: spacing.lg },
  list: { gap: spacing.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  icon: { width: 38, height: 38, borderRadius: radii.sm, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  warning: { padding: spacing.lg, borderRadius: radii.md, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderStrong, marginBottom: spacing.xl },
});
