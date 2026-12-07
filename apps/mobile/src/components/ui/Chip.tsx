import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { colors, radii, spacing } from '@/theme/tokens';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: ReactNode;
  emoji?: string;
  size?: 'md' | 'sm';
}

/** Selectable pill for filters and interests. */
export function Chip({ label, selected = false, onPress, icon, emoji, size = 'md' }: ChipProps) {
  return (
    <PressableScale
      onPress={
        onPress
          ? () => {
              void Haptics.selectionAsync();
              onPress();
            }
          : undefined
      }
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.chip, size === 'sm' && styles.small, selected ? styles.selected : styles.idle, !onPress && { opacity: 1 }]}
    >
      {icon}
      {emoji ? <Text variant="callout">{emoji}</Text> : null}
      <Text variant={size === 'sm' ? 'caption' : 'callout'} tone={selected ? 'default' : 'secondary'} style={selected && styles.selectedText}>
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    height: 38,
    paddingHorizontal: spacing.lg - 2,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  small: { height: 30, paddingHorizontal: spacing.md },
  idle: { backgroundColor: colors.surface, borderColor: colors.border },
  selected: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  selectedText: { fontFamily: 'InterTight_600SemiBold' },
});
