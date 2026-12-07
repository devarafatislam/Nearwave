import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { goBack } from '@/lib/navigation';
import { Button, Header, Screen, Text, toast } from '@/components/ui';
import { ProfileForm, profileFormValid, type ProfileFormValue } from '@/components/forms/ProfileForm';
import { DetailsForm } from '@/components/forms/DetailsForm';
import { AlbumEditor } from '@/components/profile/AlbumEditor';
import { useMe, useSaveProfile } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { ProfileDetails } from '@/api/types';
import { EMPTY_DETAILS } from '@/lib/details';
import { spacing } from '@/theme/tokens';

export default function EditProfile() {
  const me = useMe();
  const profile = me.data?.profile;
  const [value, setValue] = useState<ProfileFormValue>({
    displayName: profile?.displayName ?? '',
    bio: profile?.bio ?? '',
    pronouns: profile?.pronouns ?? '',
    interestIds: profile?.interests.map((i) => i.id) ?? [],
  });
  const [details, setDetails] = useState<ProfileDetails>(profile?.details ?? EMPTY_DETAILS);
  const save = useSaveProfile();

  const submit = () =>
    save.mutate(
      {
        displayName: value.displayName.trim(),
        bio: value.bio.trim(),
        pronouns: value.pronouns.trim() || null,
        interestIds: value.interestIds,
        // Sent in full, so a cleared field is saved as cleared.
        ...details,
      },
      {
        onSuccess: () => {
          toast.success('Profile saved');
          goBack('/profile');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <Screen scroll keyboard footer={<Button title="Save changes" onPress={submit} loading={save.isPending} disabled={!profileFormValid(value)} />}>
      <Header title="Edit profile" />
      <Section title="Photos">
        <AlbumEditor horizontalPadding={spacing.xl} />
      </Section>
      <Section title="About you">
        <ProfileForm value={value} onChange={setValue} />
      </Section>
      <Section title="Details">
        <DetailsForm value={details} onChange={setDetails} />
      </Section>
    </Screen>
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

const styles = StyleSheet.create({
  section: { gap: spacing.md, marginBottom: spacing.xxl },
  sectionTitle: { marginLeft: spacing.xs },
});
