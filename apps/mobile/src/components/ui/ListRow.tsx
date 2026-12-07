import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { colors, radii, spacing } from '@/theme/tokens';

export interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  /** Right side: a Toggle, a value, etc. Defaults to a chevron when pressable. */
  trailing?: ReactNode;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
}

export function ListRow({ title, subtitle, icon, trailing, value, onPress, destructive }: ListRowProps) {
  const content = (
    <>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <View style={styles.text}>
        <Text variant="bodyStrong" tone={destructive ? 'danger' : 'default'}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="callout" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="callout" tone="muted">
          {value}
        </Text>
      ) : null}
      {trailing ?? (onPress ? <ChevronRight size={18} color={colors.textFaint} /> : null)}
    </>
  );
  if (!onPress) return <View style={styles.row}>{content}</View>;
  return (
    <PressableScale onPress={onPress} scaleTo={0.985} style={styles.row} accessibilityLabel={title} accessibilityHint={subtitle}>
      {content}
    </PressableScale>
  );
}

/** Rounded group of rows with hairline separators. */
export function ListGroup({ title, children, footer }: { title?: string; children: ReactNode; footer?: string }) {
  return (
    <View style={styles.groupWrap}>
      {title ? (
        <Text variant="overline" tone="muted" style={styles.groupTitle}>
          {title}
        </Text>
      ) : null}
      <View style={styles.group}>{children}</View>
      {footer ? (
        <Text variant="caption" tone="faint" style={styles.groupFooter}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: radii.sm - 2,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  groupWrap: { gap: spacing.sm },
  groupTitle: { marginLeft: spacing.xs },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  groupFooter: { marginHorizontal: spacing.xs },
});
