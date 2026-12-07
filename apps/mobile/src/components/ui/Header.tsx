import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { colors, spacing } from '@/theme/tokens';

export interface HeaderProps {
  title?: string;
  subtitle?: string;
  /** Show a back button (default true). */
  back?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  /** Large serif title for top-level screens. */
  large?: boolean;
}

export function Header({ title, subtitle, back = true, onBack, right, large }: HeaderProps) {
  if (large) {
    return (
      <View style={styles.large}>
        <View style={{ flex: 1 }}>
          {subtitle ? (
            <Text variant="overline" tone="muted">
              {subtitle}
            </Text>
          ) : null}
          {title ? (
            <Text variant="display" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    );
  }
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {back ? (
          <IconButton
            icon={<ChevronLeft size={22} color={colors.text} />}
            label="Go back"
            onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))}
          />
        ) : null}
      </View>
      <View style={styles.center}>
        {title ? (
          <Text variant="subheading" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View style={[styles.side, styles.sideRight]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  side: { width: 88, flexDirection: 'row', alignItems: 'center' },
  sideRight: { justifyContent: 'flex-end', gap: spacing.sm },
  center: { flex: 1, alignItems: 'center' },
  large: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: spacing.md, paddingBottom: spacing.lg, gap: spacing.md },
  right: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.xs },
});
