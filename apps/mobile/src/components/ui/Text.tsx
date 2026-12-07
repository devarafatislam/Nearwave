import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { colors, type as typeScale, type TypeVariant } from '@/theme/tokens';

type Tone = 'default' | 'secondary' | 'muted' | 'faint' | 'accent' | 'online' | 'danger' | 'onAccent';

const toneColor: Record<Tone, string> = {
  default: colors.text,
  secondary: colors.textSecondary,
  muted: colors.textMuted,
  faint: colors.textFaint,
  accent: colors.accent,
  online: colors.online,
  danger: colors.danger,
  onAccent: colors.textOnAccent,
};

export interface TextProps extends RNTextProps {
  variant?: TypeVariant;
  tone?: Tone;
  center?: boolean;
}

/** All text in the app goes through here so the type scale stays consistent. */
export function Text({ variant = 'body', tone = 'default', center, style, ...rest }: TextProps) {
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[typeScale[variant], { color: toneColor[tone] }, center && { textAlign: 'center' }, style]}
    />
  );
}
