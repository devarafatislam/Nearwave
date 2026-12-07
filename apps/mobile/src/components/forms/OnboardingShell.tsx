import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen, Text } from '@/components/ui';
import { PressableScale } from '@/components/ui/PressableScale';
import { signOut } from '@/api/hooks';
import { colors, gradients, radii, spacing } from '@/theme/tokens';

const STEPS = 5;

export interface OnboardingShellProps {
  step: number;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  scroll?: boolean;
}

/** Shared frame for the five onboarding steps: progress, serif title, content, sticky action. */
export function OnboardingShell({ step, title, subtitle, children, footer, scroll = true }: OnboardingShellProps) {
  const qc = useQueryClient();
  return (
    <Screen keyboard scroll={scroll} glow footer={footer}>
      <View style={styles.top}>
        <View style={styles.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS, now: step }} accessibilityLabel={`Step ${step} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={styles.segment}>
              {i < step ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} /> : null}
            </View>
          ))}
        </View>
        <PressableScale onPress={() => void signOut(qc)} accessibilityLabel="Sign out" hitSlop={10}>
          <Text variant="caption" tone="muted">
            Sign out
          </Text>
        </PressableScale>
      </View>
      <Animated.View entering={FadeInDown.duration(450)} style={styles.head}>
        <Text variant="overline" tone="accent">
          Step {step} of {STEPS}
        </Text>
        <Text variant="display" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="body" tone="muted">
          {subtitle}
        </Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(120).duration(450)} style={styles.body}>
        {children}
      </Animated.View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingTop: spacing.md },
  progress: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: { flex: 1, height: 4, borderRadius: radii.pill, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  head: { gap: spacing.sm, marginTop: spacing.xxxl, marginBottom: spacing.xxl },
  body: { flexGrow: 1 },
});
