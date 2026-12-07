import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import type { ProfileDetails } from '@/api/types';
import { LOOKING_FOR, identityFacts } from '@/lib/details';
import { colors, radii, spacing } from '@/theme/tokens';

/** Who someone is, as compact tags: pronouns, orientation, identity, position, height, weight, body, status. */
export function IdentityChips({ details, pronouns }: { details: ProfileDetails; pronouns?: string | null }) {
  const facts = [pronouns ?? null, ...identityFacts(details)].filter((f): f is string => Boolean(f));
  if (facts.length === 0) return null;
  return (
    <View style={styles.wrap} accessibilityLabel={facts.join(', ')}>
      {facts.map((fact) => (
        <View key={fact} style={styles.tag}>
          <Text variant="caption" tone="secondary" style={styles.tagText}>
            {fact}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What someone is here for, with an emoji each. */
export function LookingForChips({ values }: { values: ProfileDetails['lookingFor'] }) {
  if (values.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {values.map((value) => (
        <View key={value} style={[styles.tag, styles.want]}>
          <Text variant="callout">{LOOKING_FOR[value].emoji}</Text>
          <Text variant="caption" style={styles.wantText}>
            {LOOKING_FOR[value].label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    height: 30,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tagText: { fontSize: 13 },
  want: { backgroundColor: colors.accentSoft, borderColor: colors.accentBorder },
  wantText: { fontSize: 13, color: colors.text },
});
