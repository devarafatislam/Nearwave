import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors } from '@/theme/tokens';

/** The mint "online now" signal, with a slow breathing halo. Renders nothing when offline. */
export function StatusDot({ online, size = 10, ringColor = colors.background }: { online: boolean; size?: number; ringColor?: string }) {
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (online) pulse.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
  }, [online, pulse]);
  const halo = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 1.4 }],
  }));
  if (!online) return null;
  return (
    <View accessibilityLabel="Online now" style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, backgroundColor: colors.online }, halo]} />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: colors.online,
          borderWidth: Math.max(1.5, size / 6),
          borderColor: ringColor,
        }}
      />
    </View>
  );
}
