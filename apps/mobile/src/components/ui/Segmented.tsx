import { useState } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Text } from './Text';
import { colors, motion, radii } from '@/theme/tokens';

export interface SegmentedProps<T extends string | number> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/** Segmented control with a sliding indicator. */
export function Segmented<T extends string | number>({ options, value, onChange, accessibilityLabel }: SegmentedProps<T>) {
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width / options.length;
  const indicator = useAnimatedStyle(() => ({
    width: segment - 6,
    transform: [{ translateX: withSpring(index * segment + 3, motion.spring) }],
  }));
  return (
    <View
      style={styles.track}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
    >
      {width > 0 ? <Animated.View style={[styles.indicator, indicator]} /> : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            style={styles.item}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            onPress={() => {
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
          >
            <Text variant="caption" tone={selected ? 'default' : 'muted'} style={selected && { fontFamily: 'InterTight_600SemiBold' }}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  indicator: { position: 'absolute', top: 3, bottom: 3, borderRadius: radii.pill, backgroundColor: colors.surfaceHigh },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
