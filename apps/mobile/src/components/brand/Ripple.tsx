import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';
import { gradients, palette } from '@/theme/tokens';

function Ring({ progress, size }: { progress: SharedValue<number>; size: number }) {
  const style = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - progress.value),
    transform: [{ scale: 0.25 + progress.value * 0.95 }],
  }));
  return <Animated.View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }, style]} />;
}

/**
 * The Nearwave signature: waves radiating from a glowing point: you, reaching the people around you.
 * Purely decorative (hidden from screen readers).
 */
export function Ripple({ size = 340 }: { size?: number }) {
  const a = useSharedValue(0);
  const b = useSharedValue(0);
  const c = useSharedValue(0);
  const d = useSharedValue(0);
  const values = [a, b, c, d];
  useEffect(() => {
    [a, b, c, d].forEach((value, i) => {
      value.value = withDelay(i * 900, withRepeat(withTiming(1, { duration: 3600, easing: Easing.out(Easing.cubic) }), -1, false));
    });
  }, [a, b, c, d]);
  return (
    <View style={[styles.wrap, { width: size, height: size }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((value, i) => (
        <Ring key={i} progress={value} size={size} />
      ))}
      <View style={styles.core}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', borderWidth: 1.5, borderColor: palette.rose },
  core: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: 'hidden',
    shadowColor: palette.rose,
    shadowOpacity: 0.9,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
});
