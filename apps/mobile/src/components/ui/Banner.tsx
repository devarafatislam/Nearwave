import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { colors, radii, spacing } from '@/theme/tokens';

export interface BannerProps {
  icon: ReactNode;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'info' | 'warning';
}

/** Inline notice at the top of a screen: what's going on, and one way to change it. */
export function Banner({ icon, message, actionLabel, onAction, tone = 'info' }: BannerProps) {
  return (
    <View style={[styles.wrap, tone === 'warning' && styles.warning]} accessibilityRole="summary">
      {icon}
      <Text variant="callout" tone="secondary" style={styles.text}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <PressableScale onPress={onAction} hitSlop={8} accessibilityLabel={actionLabel}>
          <Text variant="callout" tone="accent" style={styles.action}>
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  warning: { borderColor: 'rgba(255,200,92,0.35)', backgroundColor: 'rgba(255,200,92,0.08)' },
  text: { flex: 1 },
  action: { fontFamily: 'InterTight_600SemiBold' },
});
