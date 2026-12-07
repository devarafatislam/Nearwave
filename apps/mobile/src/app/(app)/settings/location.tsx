import { StyleSheet, View } from 'react-native';
import { EyeOff, Grid3x3, MapPin, MapPinOff, PauseCircle, Ruler, Smartphone } from 'lucide-react-native';
import { Button, Header, ListGroup, ListRow, Screen, Text, confirm, toast } from '@/components/ui';
import { useMe, usePauseLocation } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { openSystemSettings, useEnableLocation, useLocationAvailability, type LocationAvailability } from '@/features/location';
import { sinceLabel } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

const PERMISSION_LABEL: Record<LocationAvailability, string> = {
  granted: 'While using the app',
  denied: 'Not allowed',
  blocked: 'Not allowed (change in Settings)',
  undetermined: 'Not asked yet',
  services_off: 'Location services off',
};

const FACTS = [
  { icon: Grid3x3, text: 'Your position is rounded to a ~100 m grid before it’s stored. Your exact GPS reading never leaves the request.' },
  { icon: Ruler, text: 'Other people only see a rounded distance like “< 1 km” or “3 km”, never a map or coordinates.' },
  { icon: Smartphone, text: 'Updated only while Nearwave is open on screen. Never in the background.' },
  { icon: PauseCircle, text: 'Pausing deletes your stored position straight away and removes you from Nearby.' },
];

export default function LocationSettings() {
  const me = useMe();
  const permission = useLocationAvailability();
  const location = useEnableLocation();
  const pause = usePauseLocation();
  const sharing = Boolean(me.data?.locationSharing);
  const updatedAt = me.data?.locationUpdatedAt;
  const needsSettings = permission === 'blocked' || permission === 'services_off';

  const doPause = async () => {
    const ok = await confirm({
      title: 'Pause location sharing?',
      message: 'Your stored position is deleted and you disappear from Nearby until you turn it back on.',
      confirmLabel: 'Pause',
    });
    if (!ok) return;
    pause.mutate(undefined, { onSuccess: () => toast.success('Location paused'), onError: (e) => toast.error(errorMessage(e)) });
  };

  const refresh = async () => {
    if (await location.enable()) toast.success('Location updated');
  };

  return (
    <Screen scroll>
      <Header title="Location" />
      <View style={[styles.status, sharing ? styles.statusOn : null]}>
        {sharing ? <MapPin size={26} color={colors.online} /> : <MapPinOff size={26} color={colors.textSecondary} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="subheading">{sharing ? 'Sharing your approximate location' : 'Location sharing is paused'}</Text>
          <Text variant="callout" tone="muted">
            {sharing ? (updatedAt ? `Last updated ${sinceLabel(updatedAt)}` : 'Waiting for the first update') : 'You’re hidden from Nearby and Discover.'}
          </Text>
        </View>
      </View>

      <ListGroup>
        <ListRow
          title="Phone permission"
          value={permission ? PERMISSION_LABEL[permission] : '…'}
          icon={<Smartphone size={18} color={colors.textSecondary} />}
          onPress={needsSettings || permission === 'granted' ? openSystemSettings : undefined}
        />
        <ListRow title="Background location" value="Never" icon={<EyeOff size={18} color={colors.textSecondary} />} />
      </ListGroup>

      <View style={styles.actions}>
        {needsSettings ? (
          <Button title="Open phone settings" onPress={openSystemSettings} />
        ) : sharing ? (
          <>
            <Button title="Update now" variant="secondary" onPress={() => void refresh()} loading={location.busy} />
            <Button title="Pause sharing" variant="danger" onPress={() => void doPause()} loading={pause.isPending} />
          </>
        ) : (
          <Button title="Turn on location" onPress={() => void location.enable()} loading={location.busy} />
        )}
      </View>

      <Text variant="overline" tone="muted" style={styles.factsTitle}>
        How Nearwave uses your location
      </Text>
      <View style={styles.facts}>
        {FACTS.map(({ icon: Icon, text }) => (
          <View key={text} style={styles.fact}>
            <Icon size={18} color={colors.textSecondary} />
            <Text variant="callout" tone="secondary" style={{ flex: 1 }}>
              {text}
            </Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    marginBottom: spacing.xl,
  },
  statusOn: { backgroundColor: colors.onlineSoft, borderColor: 'rgba(61,245,168,0.25)' },
  actions: { gap: spacing.sm, marginVertical: spacing.xl },
  factsTitle: { marginLeft: spacing.xs, marginBottom: spacing.md },
  facts: { gap: spacing.lg, paddingBottom: spacing.xl },
  fact: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
});
