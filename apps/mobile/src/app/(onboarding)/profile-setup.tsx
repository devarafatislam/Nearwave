import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Text, toast } from '@/components/ui';
import { OnboardingShell } from '@/components/forms/OnboardingShell';
import { ProfileForm, profileFormValid, type ProfileFormValue } from '@/components/forms/ProfileForm';
import { DetailsForm } from '@/components/forms/DetailsForm';
import { useMe, useSaveProfile } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { ProfileDetails } from '@/api/types';
import { EMPTY_DETAILS } from '@/lib/details';
import { spacing } from '@/theme/tokens';

export default function ProfileSetup() {
  const me = useMe();
  const existing = me.data?.profile;
  const [value, setValue] = useState<ProfileFormValue>({
    displayName: existing?.displayName ?? '',
    bio: existing?.bio ?? '',
    pronouns: existing?.pronouns ?? '',
    interestIds: existing?.interests.map((i) => i.id) ?? [],
  });
  const [details, setDetails] = useState<ProfileDetails>(existing?.details ?? EMPTY_DETAILS);
  const save = useSaveProfile();

  const submit = () =>
    save.mutate(
      { displayName: value.displayName.trim(), bio: value.bio.trim(), pronouns: value.pronouns.trim() || null, interestIds: value.interestIds, ...details },
      { onSuccess: () => router.replace('/photo'), onError: (e) => toast.error(errorMessage(e)) },
    );

  return (
    <OnboardingShell
      step={2}
      title="Introduce yourself"
      subtitle="This is what people nearby see first. You can change it any time."
      footer={<Button title="Continue" onPress={submit} loading={save.isPending} disabled={!profileFormValid(value)} />}
    >
      <ProfileForm value={value} onChange={setValue} />
      <View style={styles.details}>
        <Text variant="heading">A bit more about you</Text>
        <DetailsForm value={details} onChange={setDetails} />
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  details: { gap: spacing.sm, marginTop: spacing.xxl },
});
