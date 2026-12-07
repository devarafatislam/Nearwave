import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Minus, Plus, X } from 'lucide-react-native';
import { Chip, IconButton, PressableScale, Text } from '@/components/ui';
import type { ProfileDetails } from '@/api/types';
import {
  BODY_LABELS,
  GENDER_LABELS,
  HEIGHT_RANGE,
  LOOKING_FOR,
  ORIENTATION_LABELS,
  POSITION_LABELS,
  RELATIONSHIP_LABELS,
  WEIGHT_RANGE,
  optionsOf,
} from '@/lib/details';
import { colors, radii, spacing } from '@/theme/tokens';

interface DetailsFormProps {
  value: ProfileDetails;
  onChange: (value: ProfileDetails) => void;
}

/**
 * The optional "about me" details. Every field can be left empty or cleared (tap a selected chip
 * again), and empty fields never appear on the profile.
 */
export function DetailsForm({ value, onChange }: DetailsFormProps) {
  const set = (patch: Partial<ProfileDetails>) => onChange({ ...value, ...patch });
  const toggleWant = (want: ProfileDetails['lookingFor'][number]) =>
    set({ lookingFor: value.lookingFor.includes(want) ? value.lookingFor.filter((w) => w !== want) : [...value.lookingFor, want] });

  return (
    <View style={styles.wrap}>
      <Text variant="callout" tone="muted">
        All optional. Only what you fill in shows on your profile, and you can clear anything at any time.
      </Text>

      <Group title="Looking for" hint="Pick any">
        {(Object.keys(LOOKING_FOR) as (keyof typeof LOOKING_FOR)[]).map((want) => (
          <Chip key={want} size="sm" label={LOOKING_FOR[want].label} emoji={LOOKING_FOR[want].emoji} selected={value.lookingFor.includes(want)} onPress={() => toggleWant(want)} />
        ))}
      </Group>

      <SingleGroup title="I am" labels={GENDER_LABELS} selected={value.genderIdentity} onSelect={(genderIdentity) => set({ genderIdentity })} />
      <SingleGroup title="Orientation" labels={ORIENTATION_LABELS} selected={value.orientation} onSelect={(orientation) => set({ orientation })} />
      <SingleGroup title="Position" labels={POSITION_LABELS} selected={value.position} onSelect={(position) => set({ position })} />
      <SingleGroup title="Body" labels={BODY_LABELS} selected={value.bodyType} onSelect={(bodyType) => set({ bodyType })} />
      <SingleGroup title="Relationship" labels={RELATIONSHIP_LABELS} selected={value.relationshipStatus} onSelect={(relationshipStatus) => set({ relationshipStatus })} />

      <View style={styles.measures}>
        <Measure label="Height" unit="cm" value={value.heightCm} start={172} range={HEIGHT_RANGE} onChange={(heightCm) => set({ heightCm })} />
        <Measure label="Weight" unit="kg" value={value.weightKg} start={70} range={WEIGHT_RANGE} onChange={(weightKg) => set({ weightKg })} />
      </View>
    </View>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <View style={styles.groupHead}>
        <Text variant="caption" tone="secondary">
          {title}
        </Text>
        {hint ? (
          <Text variant="caption" tone="faint">
            {hint}
          </Text>
        ) : null}
      </View>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

function SingleGroup<T extends string>({ title, labels, selected, onSelect }: { title: string; labels: Record<T, string>; selected: T | null; onSelect: (value: T | null) => void }) {
  return (
    <Group title={title}>
      {optionsOf(labels).map((option) => (
        <Chip
          key={option.value}
          size="sm"
          label={option.label}
          selected={selected === option.value}
          onPress={() => onSelect(selected === option.value ? null : option.value)}
        />
      ))}
    </Group>
  );
}

/** A number you can leave unset: "Add height", then − 172 cm + with a clear button. */
function Measure({
  label,
  unit,
  value,
  start,
  range,
  onChange,
}: {
  label: string;
  unit: string;
  value: number | null;
  start: number;
  range: { min: number; max: number };
  onChange: (value: number | null) => void;
}) {
  if (value === null) {
    return (
      <PressableScale onPress={() => onChange(start)} style={[styles.measure, styles.measureEmpty]} accessibilityLabel={`Add ${label.toLowerCase()}`}>
        <Plus size={16} color={colors.textSecondary} />
        <Text variant="callout" tone="secondary">
          Add {label.toLowerCase()}
        </Text>
      </PressableScale>
    );
  }
  return <MeasureStepper label={label} unit={unit} value={value} range={range} onChange={onChange} />;
}

/** − value + : the value itself can also be typed. Out-of-range numbers snap to the nearest limit. */
function MeasureStepper({
  label,
  unit,
  value,
  range,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  range: { min: number; max: number };
  onChange: (value: number | null) => void;
}) {
  // What is being typed, until it's committed; null shows the value itself.
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(range.max, Math.max(range.min, n));
  const step = (delta: number) => {
    setDraft(null);
    onChange(clamp(value + delta));
  };
  const commit = () => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    if (Number.isFinite(n)) onChange(clamp(n));
    setDraft(null);
  };
  return (
    <View
      style={styles.measure}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ min: range.min, max: range.max, now: value, text: `${value} ${unit}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <IconButton size={34} icon={<Minus size={16} color={colors.text} />} label={`Less ${label.toLowerCase()}`} onPress={() => step(-1)} />
      <View style={styles.measureValue}>
        <Text variant="caption" tone="muted">
          {label} ({unit})
        </Text>
        <TextInput
          value={draft ?? String(value)}
          onChangeText={(text) => setDraft(text.replace(/\D/g, ''))}
          onEndEditing={commit}
          onSubmitEditing={commit}
          keyboardType="number-pad"
          maxLength={3}
          selectTextOnFocus
          style={styles.measureInput}
          keyboardAppearance="dark"
          accessibilityLabel={`${label} in ${unit}`}
          maxFontSizeMultiplier={1.4}
        />
      </View>
      <IconButton size={34} icon={<Plus size={16} color={colors.text} />} label={`More ${label.toLowerCase()}`} onPress={() => step(1)} />
      <IconButton size={30} variant="plain" icon={<X size={14} color={colors.textFaint} />} label={`Clear ${label.toLowerCase()}`} onPress={() => onChange(null)} style={styles.clear} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.lg },
  group: { gap: spacing.sm },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  measures: { gap: spacing.sm },
  measure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  measureEmpty: { justifyContent: 'center', borderStyle: 'dashed', borderColor: colors.borderStrong },
  measureValue: { flex: 1, alignItems: 'center' },
  measureInput: { color: colors.text, fontFamily: 'InterTight_600SemiBold', fontSize: 17, padding: 0, minWidth: 48, textAlign: 'center' },
  clear: { marginLeft: spacing.xs },
});
