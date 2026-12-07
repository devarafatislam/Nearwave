import { StyleSheet, View } from 'react-native';
import { PressableScale, Text } from '@/components/ui';
import { spacing } from '@/theme/tokens';

export interface Stat {
  label: string;
  value: number;
  onPress?: () => void;
}

function compact(n: number) {
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

/** Counts side by side: "128 Followers · 64 Following · 12 Moments". */
export function StatsRow({ stats }: { stats: Stat[] }) {
  return (
    <View style={styles.row}>
      {stats.map((stat) => {
        const content = (
          <>
            <Text variant="heading" style={styles.value}>
              {compact(stat.value)}
            </Text>
            <Text variant="caption" tone="muted">
              {stat.label}
            </Text>
          </>
        );
        return stat.onPress ? (
          <PressableScale key={stat.label} onPress={stat.onPress} style={styles.stat} accessibilityLabel={`${stat.value} ${stat.label}`} scaleTo={0.94}>
            {content}
          </PressableScale>
        ) : (
          <View key={stat.label} style={styles.stat} accessible accessibilityLabel={`${stat.value} ${stat.label}`}>
            {content}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xl },
  stat: { alignItems: 'flex-start', minHeight: 44, justifyContent: 'center' },
  value: { lineHeight: 24 },
});
