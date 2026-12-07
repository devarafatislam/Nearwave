import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { Text } from '@/components/ui';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

/** Six-box one-time-code entry backed by a single hidden input (works with SMS/email autofill). */
export function CodeInput({ value, onChange, error }: { value: string; onChange: (code: string) => void; error?: string | null }) {
  const ref = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.sm }}>
      <Pressable onPress={() => ref.current?.focus()} style={styles.row} accessibilityLabel="Verification code" accessibilityHint="Enter the 6-digit code">
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && (i === value.length || (i === 5 && value.length === 6));
          return (
            <View key={i} style={[styles.box, active && styles.active, error ? styles.error : null]}>
              <Text variant="heading" style={styles.digit}>
                {value[i] ?? ''}
              </Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={styles.hidden}
        caretHidden
      />
      {error ? (
        <Text variant="caption" tone="danger" center accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  box: {
    flex: 1,
    aspectRatio: 0.86,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: { borderColor: colors.accent, backgroundColor: colors.surfaceRaised },
  error: { borderColor: 'rgba(255,77,94,0.55)' },
  digit: { fontFamily: fonts.semibold, fontSize: 24 },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
});
