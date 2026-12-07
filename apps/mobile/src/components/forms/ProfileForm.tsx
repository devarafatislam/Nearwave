import { StyleSheet, View } from 'react-native';
import { Chip, Input, Skeleton, Text } from '@/components/ui';
import { useInterests } from '@/api/hooks';
import { spacing } from '@/theme/tokens';

export interface ProfileFormValue {
  displayName: string;
  bio: string;
  pronouns: string;
  interestIds: number[];
}

export const MAX_INTERESTS = 10;

export function profileFormValid(v: ProfileFormValue) {
  return v.displayName.trim().length >= 2 && /^[\p{L}\p{M}\p{N} .'’-]+$/u.test(v.displayName.trim());
}

/** Name, bio, pronouns and interests: shared by onboarding and Edit profile. */
export function ProfileForm({ value, onChange }: { value: ProfileFormValue; onChange: (v: ProfileFormValue) => void }) {
  const interests = useInterests();
  const set = (patch: Partial<ProfileFormValue>) => onChange({ ...value, ...patch });
  const toggle = (id: number) => {
    const has = value.interestIds.includes(id);
    if (!has && value.interestIds.length >= MAX_INTERESTS) return;
    set({ interestIds: has ? value.interestIds.filter((x) => x !== id) : [...value.interestIds, id] });
  };
  const nameInvalid = value.displayName.trim().length > 0 && !profileFormValid(value);

  return (
    <View style={styles.wrap}>
      <Input
        label="Display name"
        value={value.displayName}
        onChangeText={(displayName) => set({ displayName })}
        maxLength={40}
        autoCapitalize="words"
        autoComplete="name-given"
        placeholder="What should people call you?"
        error={nameInvalid ? 'Use letters, numbers and spaces only' : null}
      />
      <Input
        label="About you"
        value={value.bio}
        onChangeText={(bio) => set({ bio })}
        maxLength={300}
        multiline
        counter
        placeholder="A line or two: what you’re into, what you’re up for."
      />
      <Input
        label="Pronouns (optional)"
        value={value.pronouns}
        onChangeText={(pronouns) => set({ pronouns })}
        maxLength={24}
        autoCapitalize="none"
        placeholder="e.g. she/her"
      />
      <View style={styles.interestsHead}>
        <Text variant="caption" tone="secondary">
          Interests
        </Text>
        <Text variant="caption" tone="faint">
          {value.interestIds.length}/{MAX_INTERESTS}
        </Text>
      </View>
      <View style={styles.chips}>
        {interests.isLoading
          ? Array.from({ length: 12 }, (_, i) => <Skeleton key={i} width={70 + (i % 3) * 24} height={38} radius={19} />)
          : interests.data?.map((interest) => (
              <Chip
                key={interest.id}
                label={interest.label}
                emoji={interest.emoji}
                selected={value.interestIds.includes(interest.id)}
                onPress={() => toggle(interest.id)}
              />
            ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  interestsHead: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.md, marginHorizontal: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
