import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { router } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';
import { Button, Text, confirm } from '@/components/ui';
import { OnboardingShell } from '@/components/forms/OnboardingShell';
import { useSetBirthday } from '@/api/hooks';
import { ApiError, errorMessage } from '@/api/client';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

function parse(day: string, month: string, year: string) {
  const d = Number(day), m = Number(month), y = Number(year);
  if (!d || !m || year.length !== 4) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() < m - 1 || (now.getUTCMonth() === m - 1 && now.getUTCDate() < d)) age -= 1;
  return { iso: `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`, age };
}

export default function Birthday() {
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const monthRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);
  const setBirthday = useSetBirthday();
  const parsed = parse(day, month, year);
  const invalid = day.length > 0 && month.length > 0 && year.length === 4 && (!parsed || parsed.age > 120 || parsed.age < 0);

  const submit = async () => {
    if (!parsed) return;
    const ok = await confirm({
      title: `You’re ${parsed.age}?`,
      message: 'Your date of birth can’t be changed later. Only your age is shown, and you can hide it.',
      confirmLabel: 'Yes, that’s right',
      cancelLabel: 'Let me fix it',
    });
    if (!ok) return;
    setBirthday.mutate(parsed.iso, {
      onSuccess: () => router.replace('/location'),
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'underage') router.replace('/suspended');
      },
    });
  };

  return (
    <OnboardingShell
      step={4}
      title="When’s your birthday?"
      subtitle="Nearwave is for adults. We use your date of birth only to confirm you’re 18 or older and to show your age."
      footer={<Button title="Continue" onPress={() => void submit()} loading={setBirthday.isPending} disabled={!parsed || invalid} />}
    >
      <View style={styles.row}>
        <DigitField label="Day" placeholder="DD" max={2} value={day} onChange={setDay} onFilled={() => monthRef.current?.focus()} />
        <DigitField label="Month" placeholder="MM" max={2} value={month} onChange={setMonth} onFilled={() => yearRef.current?.focus()} inputRef={monthRef} />
        <DigitField label="Year" placeholder="YYYY" max={4} value={year} onChange={setYear} inputRef={yearRef} />
      </View>
      {invalid ? (
        <Text variant="callout" tone="danger" style={styles.note}>
          That date doesn’t look right.
        </Text>
      ) : parsed ? (
        <Text variant="callout" tone="secondary" style={styles.note}>
          You’ll show as {parsed.age}.
        </Text>
      ) : null}
      {setBirthday.isError && !(setBirthday.error instanceof ApiError && setBirthday.error.code === 'underage') ? (
        <Text variant="callout" tone="danger" style={styles.note}>
          {errorMessage(setBirthday.error)}
        </Text>
      ) : null}
      <View style={styles.assurance}>
        <ShieldCheck size={18} color={colors.online} />
        <Text variant="callout" tone="muted" style={{ flex: 1 }}>
          Your full date of birth is never shown to other members.
        </Text>
      </View>
    </OnboardingShell>
  );
}

/** One part of the date: digits only, and moves on to the next part once it's full. */
function DigitField({
  label,
  placeholder,
  max,
  value,
  onChange,
  onFilled,
  inputRef,
}: {
  label: string;
  placeholder: string;
  max: number;
  value: string;
  onChange: (value: string) => void;
  onFilled?: () => void;
  inputRef?: React.Ref<TextInputInstance>;
}) {
  return (
    <View style={[styles.field, max === 4 && { flex: 1.6 }]}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '').slice(0, max);
          onChange(digits);
          if (digits.length === max) onFilled?.();
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        keyboardType="number-pad"
        maxLength={max}
        accessibilityLabel={label}
        keyboardAppearance="dark"
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md },
  field: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  input: { color: colors.text, fontFamily: fonts.semibold, fontSize: 26, paddingVertical: spacing.xs },
  note: { marginTop: spacing.lg, marginLeft: spacing.xs },
  assurance: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', marginTop: spacing.xxxl, padding: spacing.lg, borderRadius: radii.md, backgroundColor: colors.onlineSoft },
});
