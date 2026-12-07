import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Camera, ImagePlus } from 'lucide-react-native';
import { Button, Text, toast } from '@/components/ui';
import { PressableScale } from '@/components/ui/PressableScale';
import { OnboardingShell } from '@/components/forms/OnboardingShell';
import { useMe, useUploadPhoto } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { pickImage } from '@/lib/images';
import { colors, gradients, radii, spacing } from '@/theme/tokens';

export default function Photo() {
  const me = useMe();
  const [local, setLocal] = useState<string | null>(null);
  const upload = useUploadPhoto();
  const preview = local ?? me.data?.profile?.photoUrl ?? null;

  const choose = async (source: 'library' | 'camera') => {
    const picked = await pickImage({ source, square: true, maxSize: 1350 });
    if (!picked) return;
    const { uri } = picked;
    setLocal(uri);
    upload.mutate(uri, { onError: (e) => toast.error(errorMessage(e)) });
  };

  const done = Boolean(me.data?.onboarding.photo) && !upload.isPending && !upload.isError;

  return (
    <OnboardingShell
      step={3}
      title="Add your best photo"
      subtitle="A clear photo of you gets far more replies. Location data inside the photo is removed before anyone sees it."
      footer={<Button title="Continue" onPress={() => router.replace('/birthday')} disabled={!done} loading={upload.isPending} />}
    >
      <PressableScale onPress={() => void choose('library')} style={styles.frame} accessibilityLabel={preview ? 'Change photo' : 'Choose a photo'}>
        {preview ? (
          <>
            <Image source={{ uri: preview }} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
            <LinearGradient colors={gradients.photoScrim} style={styles.scrim} />
            <Text variant="caption" style={styles.change}>
              Tap to change
            </Text>
          </>
        ) : (
          <View style={styles.empty}>
            <View style={styles.iconHalo}>
              <ImagePlus size={30} color={colors.text} />
            </View>
            <Text variant="subheading">Choose from library</Text>
            <Text variant="callout" tone="muted" center>
              Portrait works best. JPEG or PNG.
            </Text>
          </View>
        )}
      </PressableScale>
      <Button
        title="Take a photo"
        variant="secondary"
        icon={<Camera size={18} color={colors.text} />}
        onPress={() => void choose('camera')}
        style={styles.camera}
      />
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    width: '78%',
    aspectRatio: 4 / 5,
    borderRadius: radii.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  iconHalo: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '40%' },
  change: { position: 'absolute', bottom: spacing.lg, alignSelf: 'center' },
  camera: { marginTop: spacing.xl },
});
