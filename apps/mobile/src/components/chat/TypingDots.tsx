import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { colors, radii, spacing } from '@/theme/tokens';

function Dot({ value }: { value: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({ opacity: 0.35 + value.value * 0.65, transform: [{ translateY: -3 * value.value }] }));
  return <Animated.View style={[styles.dot, style]} />;
}

/** The other person's "typing…" bubble. */
export function TypingDots() {
  const a = useSharedValue(0);
  const b = useSharedValue(0);
  const c = useSharedValue(0);
  useEffect(() => {
    [a, b, c].forEach((v, i) => {
      v.value = withDelay(i * 140, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0, { duration: 320 })), -1, false));
    });
  }, [a, b, c]);
  return (
    <View style={styles.bubble} accessibilityLabel="Typing" accessibilityLiveRegion="polite">
      <Dot value={a} />
      <Dot value={b} />
      <Dot value={c} />
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-start',
    marginLeft: spacing.lg,
    marginTop: spacing.md,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textSecondary },
});
