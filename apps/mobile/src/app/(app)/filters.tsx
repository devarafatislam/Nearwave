import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { goBack } from '@/lib/navigation';
import { Minus, Plus, X } from 'lucide-react-native';
import { Button, Chip, IconButton, ListGroup, ListRow, Screen, Segmented, Skeleton, Text, Toggle } from '@/components/ui';
import { useInterests, useUpdatePrivacy } from '@/api/hooks';
import type { NearbyFilters, NearbySort } from '@/api/types';
import { DEFAULT_FILTERS, RADIUS_OPTIONS, useFilters } from '@/stores/filters';
import { BODY_LABELS, GENDER_LABELS, HEIGHT_RANGE, LOOKING_FOR, ORIENTATION_LABELS, POSITION_LABELS, RELATIONSHIP_LABELS, WEIGHT_RANGE, optionsOf } from '@/lib/details';
import { colors, radii, spacing } from '@/theme/tokens';

const SORTS: { value: NearbySort; label: string }[] = [
  { value: 'distance', label: 'Nearest' },
  { value: 'active', label: 'Active' },
  { value: 'new', label: 'Newest' },
];

export default function Filters() {
  const current = useFilters((s) => s.filters);
  const apply = useFilters((s) => s.set);
  const [draft, setDraft] = useState<NearbyFilters>(current);
  const interests = useInterests();
  const updatePrivacy = useUpdatePrivacy();
  const patch = (p: Partial<NearbyFilters>) => setDraft((d) => ({ ...d, ...p }));

  const save = () => {
    apply(draft);
    // Radius and age range are remembered on the account for next time.
    const saved: Partial<Pick<NearbyFilters, 'radiusKm' | 'ageMin' | 'ageMax'>> = {};
    if (draft.radiusKm !== current.radiusKm) saved.radiusKm = draft.radiusKm;
    if (draft.ageMin !== current.ageMin) saved.ageMin = draft.ageMin;
    if (draft.ageMax !== current.ageMax) saved.ageMax = draft.ageMax;
    if (Object.keys(saved).length) updatePrivacy.mutate(saved);
    goBack('/nearby');
  };

  return (
    <Screen
      scroll
      edges={['top', 'bottom']}
      footer={
        <View style={styles.footer}>
          <Button title="Reset" variant="secondary" size="md" fullWidth={false} onPress={() => setDraft(DEFAULT_FILTERS)} style={styles.reset} />
          <Button title="Show people" size="md" onPress={save} style={{ flex: 1 }} />
        </View>
      }
    >
      <View style={styles.top}>
        <Text variant="title" accessibilityRole="header">
          Filters
        </Text>
        <IconButton icon={<X size={20} color={colors.text} />} label="Close" onPress={() => goBack('/nearby')} />
      </View>

      <Section title="Distance">
        <Segmented
          accessibilityLabel="Search radius"
          options={RADIUS_OPTIONS.map((r) => ({ value: r, label: `${r} km` }))}
          value={draft.radiusKm}
          onChange={(radiusKm) => patch({ radiusKm })}
        />
      </Section>

      <Section title="Sort by">
        <Segmented accessibilityLabel="Sort order" options={SORTS} value={draft.sort} onChange={(sort) => patch({ sort })} />
      </Section>

      <ListGroup>
        <ListRow title="Online now" subtitle="Only people with the app open" trailing={<Toggle value={draft.online} onChange={(online) => patch({ online })} label="Online now" />} />
        <ListRow title="Active today" subtitle="Seen in the last 24 hours" trailing={<Toggle value={draft.recent} onChange={(recent) => patch({ recent })} label="Active today" />} />
        <ListRow title="People I follow" subtitle="Only show people you follow" trailing={<Toggle value={draft.following} onChange={(following) => patch({ following })} label="People I follow" />} />
      </ListGroup>

      <Section title="Age">
        <View style={styles.ages}>
          <Stepper label="From" value={draft.ageMin} min={18} max={draft.ageMax} onChange={(ageMin) => patch({ ageMin })} />
          <View style={styles.dash} />
          <Stepper label="To" value={draft.ageMax} min={draft.ageMin} max={99} onChange={(ageMax) => patch({ ageMax })} />
        </View>
      </Section>

      <Section title="Looking for">
        <View style={styles.chips}>
          {(Object.keys(LOOKING_FOR) as (keyof typeof LOOKING_FOR)[]).map((want) => (
            <Chip
              key={want}
              size="sm"
              label={LOOKING_FOR[want].label}
              emoji={LOOKING_FOR[want].emoji}
              selected={draft.lookingFor.includes(want)}
              onPress={() => patch({ lookingFor: toggle(draft.lookingFor, want) })}
            />
          ))}
        </View>
      </Section>

      <MultiSection title="Identity" labels={GENDER_LABELS} selected={draft.genderIdentities} onChange={(genderIdentities) => patch({ genderIdentities })} />
      <MultiSection title="Orientation" labels={ORIENTATION_LABELS} selected={draft.orientations} onChange={(orientations) => patch({ orientations })} />
      <MultiSection title="Position" labels={POSITION_LABELS} selected={draft.positions} onChange={(positions) => patch({ positions })} />
      <MultiSection title="Body" labels={BODY_LABELS} selected={draft.bodyTypes} onChange={(bodyTypes) => patch({ bodyTypes })} />
      <MultiSection title="Relationship" labels={RELATIONSHIP_LABELS} selected={draft.relationshipStatuses} onChange={(relationshipStatuses) => patch({ relationshipStatuses })} />

      <Section title="Height (cm)">
        <RangeRow
          range={HEIGHT_RANGE}
          start={{ min: 165, max: 185 }}
          min={draft.heightMin}
          max={draft.heightMax}
          onChange={(heightMin, heightMax) => patch({ heightMin, heightMax })}
          label="height"
        />
      </Section>
      <Section title="Weight (kg)">
        <RangeRow
          range={WEIGHT_RANGE}
          start={{ min: 60, max: 85 }}
          min={draft.weightMin}
          max={draft.weightMax}
          onChange={(weightMin, weightMax) => patch({ weightMin, weightMax })}
          label="weight"
        />
      </Section>
      <Text variant="caption" tone="faint" style={styles.note}>
        Detail filters only match people who chose to share that detail.
      </Text>

      <Section title="Into">
        <View style={styles.chips}>
          {interests.isLoading
            ? Array.from({ length: 10 }, (_, i) => <Skeleton key={i} width={70 + (i % 3) * 22} height={38} radius={19} />)
            : interests.data?.map((interest) => (
                <Chip
                  key={interest.id}
                  label={interest.label}
                  emoji={interest.emoji}
                  selected={draft.interest === interest.slug}
                  onPress={() => patch({ interest: draft.interest === interest.slug ? null : interest.slug })}
                />
              ))}
        </View>
      </Section>
    </Screen>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function MultiSection<T extends string>({ title, labels, selected, onChange }: { title: string; labels: Record<T, string>; selected: T[]; onChange: (values: T[]) => void }) {
  return (
    <Section title={title}>
      <View style={styles.chips}>
        {optionsOf(labels).map((option) => (
          <Chip key={option.value} size="sm" label={option.label} selected={selected.includes(option.value)} onPress={() => onChange(toggle(selected, option.value))} />
        ))}
      </View>
    </Section>
  );
}

/** "Any" until set; then two steppers for the lower and upper bound. */
function RangeRow({
  range,
  start,
  min,
  max,
  onChange,
  label,
}: {
  range: { min: number; max: number };
  start: { min: number; max: number };
  min: number | null;
  max: number | null;
  onChange: (min: number | null, max: number | null) => void;
  label: string;
}) {
  if (min === null && max === null) {
    return <Chip label={`Any ${label}`} selected={false} onPress={() => onChange(start.min, start.max)} icon={<Plus size={14} color={colors.textSecondary} />} />;
  }
  const lo = min ?? range.min;
  const hi = max ?? range.max;
  return (
    <View style={styles.ages}>
      <Stepper label="From" noun={label} value={lo} min={range.min} max={hi} step={5} onChange={(v) => onChange(v, hi)} />
      <View style={styles.dash} />
      <Stepper label="To" noun={label} value={hi} min={lo} max={range.max} step={5} onChange={(v) => onChange(lo, v)} />
      <IconButton icon={<X size={16} color={colors.textMuted} />} label={`Any ${label}`} size={34} variant="plain" onPress={() => onChange(null, null)} />
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="overline" tone="muted" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Stepper({
  label,
  noun = 'age',
  value,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  noun?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const down = () => onChange(Math.max(min, value - step));
  const up = () => onChange(Math.min(max, value + step));
  return (
    <View style={styles.stepper} accessible accessibilityRole="adjustable" accessibilityLabel={`${label} ${noun}`} accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'increment' && value < max) up();
        if (e.nativeEvent.actionName === 'decrement' && value > min) down();
      }}
    >
      <IconButton icon={<Minus size={18} color={colors.text} />} label={`Decrease ${label.toLowerCase()} ${noun}`} size={38} onPress={() => value > min && down()} />
      <View style={styles.stepperValue}>
        <Text variant="caption" tone="muted">
          {label}
        </Text>
        <Text variant="heading">{noun === 'age' && value === 99 ? '99+' : value}</Text>
      </View>
      <IconButton icon={<Plus size={18} color={colors.text} />} label={`Increase ${label.toLowerCase()} ${noun}`} size={38} onPress={() => value < max && up()} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing.lg, paddingBottom: spacing.md },
  section: { gap: spacing.sm, marginVertical: spacing.md },
  sectionTitle: { marginLeft: spacing.xs },
  ages: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dash: { width: 10, height: 2, borderRadius: 1, backgroundColor: colors.textFaint },
  stepper: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  stepperValue: { alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: { flexDirection: 'row', gap: spacing.md },
  note: { marginHorizontal: spacing.xs, marginBottom: spacing.sm },
  reset: { paddingHorizontal: spacing.xl },
});
