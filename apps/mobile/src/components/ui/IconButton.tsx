import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { colors, radii } from '@/theme/tokens';
import { behindContent } from './layers';

export interface IconButtonProps {
  icon: ReactNode;
  onPress?: () => void;
  label: string;
  /** "glass" floats over imagery; "solid" sits on surfaces; "plain" has no background. */
  variant?: 'glass' | 'solid' | 'plain';
  size?: number;
  badge?: number;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, onPress, label, variant = 'solid', size = 44, badge, style }: IconButtonProps) {
  return (
    <PressableScale
      onPress={() => {
        void Haptics.selectionAsync();
        onPress?.();
      }}
      accessibilityLabel={label}
      hitSlop={8}
      scaleTo={0.92}
      style={[
        styles.base,
        { width: size, height: size, borderRadius: size / 2 },
        variant === 'solid' && styles.solid,
        style,
      ]}
    >
      {variant === 'glass' ? (
        <BlurView intensity={40} tint="dark" style={[StyleSheet.absoluteFill, { borderRadius: size / 2, overflow: 'hidden' }, behindContent]} />
      ) : null}
      {icon}
      {badge ? (
        <View style={styles.badge}>
          <Text variant="caption" tone="onAccent" style={styles.badgeText}>
            {badge > 99 ? '99+' : badge}
          </Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'visible' },
  solid: { backgroundColor: colors.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  badgeText: { fontSize: 10, lineHeight: 12 },
});
