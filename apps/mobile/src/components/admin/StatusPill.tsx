import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { AccountStatus } from '@/api/admin';
import { colors, radii, spacing } from '@/theme/tokens';

/** "Active", "Suspended · until 12 Dec" or "Banned". */
export function StatusPill({ status, suspendedUntil }: { status: AccountStatus; suspendedUntil?: string | null }) {
  const label =
    status === 'SUSPENDED'
      ? suspendedUntil
        ? `Suspended · until ${new Date(suspendedUntil).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
        : 'Suspended'
      : status === 'BANNED'
        ? 'Banned'
        : 'Active';
  const tint = status === 'ACTIVE' ? colors.online : status === 'SUSPENDED' ? colors.warning : colors.danger;
  return (
    <View style={[styles.pill, { borderColor: tint }]}>
      <View style={[styles.dot, { backgroundColor: tint }]} />
      <Text variant="caption" style={{ color: tint }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill, borderWidth: 1 },
  dot: { width: 6, height: 6, borderRadius: 3 },
});
