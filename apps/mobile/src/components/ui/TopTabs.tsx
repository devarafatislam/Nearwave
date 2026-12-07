import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Text } from './Text';
import { colors, gradients, motion, radii, spacing } from '@/theme/tokens';

export interface TopTabsProps<T extends string> {
  tabs: readonly { value: T; label: string; badge?: number }[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

/**
 * Text tabs across the top of a screen (Nearby / Online / New / Following): the selected one is
 * larger and bold, with a short gradient underline that slides between tabs.
 */
export function TopTabs<T extends string>({ tabs, value, onChange, accessibilityLabel }: TopTabsProps<T>) {
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const current = layouts[value];
  const underline = useAnimatedStyle(() => ({
    opacity: current ? 1 : 0,
    width: withSpring(current ? Math.max(14, current.width * 0.45) : 0, motion.spring),
    transform: [{ translateX: withSpring(current ? current.x + current.width * 0.275 : 0, motion.spring) }],
  }));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} accessibilityRole="tablist" accessibilityLabel={accessibilityLabel}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            onLayout={(e: LayoutChangeEvent) => {
              const { x, width } = e.nativeEvent.layout;
              setLayouts((all) => (all[tab.value]?.x === x && all[tab.value]?.width === width ? all : { ...all, [tab.value]: { x, width } }));
            }}
            onPress={() => {
              if (selected) return;
              void Haptics.selectionAsync();
              onChange(tab.value);
            }}
            style={styles.tab}
            hitSlop={6}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} new` : tab.label}
          >
            <Text variant={selected ? 'heading' : 'subheading'} tone={selected ? 'default' : 'muted'} style={selected ? styles.selected : styles.idle}>
              {tab.label}
            </Text>
            {tab.badge ? <View style={styles.dot} /> : null}
          </Pressable>
        );
      })}
      <Animated.View style={[styles.underline, underline]} pointerEvents="none">
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'flex-end', gap: spacing.xl, paddingBottom: spacing.sm },
  tab: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: spacing.xs },
  selected: { fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
  idle: { lineHeight: 28 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent, marginLeft: 3, marginTop: 4 },
  underline: { position: 'absolute', left: 0, bottom: 2, height: 4, borderRadius: radii.pill, overflow: 'hidden' },
});
