import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Text } from './Text';
import { Button } from './Button';
import { colors, gradients, spacing } from '@/theme/tokens';
import { behindContent } from './layers';

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Friendly, specific empty and error states: always say what happened and what to do next. */
export function EmptyState({ icon, title, message, actionLabel, onAction, secondaryLabel, onSecondary }: EmptyStateProps) {
  return (
    <Animated.View entering={FadeInDown.duration(380)} style={styles.wrap}>
      <View style={styles.halo}>
        <LinearGradient colors={gradients.brandSoft} style={[StyleSheet.absoluteFill, behindContent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
        {icon}
      </View>
      <Text variant="title" center>
        {title}
      </Text>
      <Text variant="body" tone="muted" center style={styles.message}>
        {message}
      </Text>
      {actionLabel ? <Button title={actionLabel} onPress={onAction} fullWidth={false} style={styles.action} /> : null}
      {secondaryLabel ? <Button title={secondaryLabel} variant="ghost" onPress={onSecondary} fullWidth={false} size="md" /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xxxl, paddingVertical: spacing.huge, gap: spacing.md },
  halo: {
    width: 88,
    height: 88,
    borderRadius: 44,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  message: { maxWidth: 300 },
  action: { marginTop: spacing.md, paddingHorizontal: spacing.xxxl },
});
