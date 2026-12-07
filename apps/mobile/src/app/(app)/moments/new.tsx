import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { goBack } from '@/lib/navigation';
import { Image } from 'expo-image';
import { Camera, ImagePlus, ShieldCheck, X } from 'lucide-react-native';
import { Avatar, Button, IconButton, PressableScale, Screen, Text, confirm, toast } from '@/components/ui';
import { useMe } from '@/api/hooks';
import { useCreateMoment } from '@/api/community';
import { errorMessage } from '@/api/client';
import { pickImage, type PickedImage } from '@/lib/images';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

const MAX_PHOTOS = 4;
const MAX_LENGTH = 1000;

export default function NewMoment() {
  const me = useMe();
  const profile = me.data?.profile;
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const create = useCreateMoment();
  const canPost = (body.trim().length > 0 || photos.length > 0) && !create.isPending;

  const add = async (source: 'library' | 'camera') => {
    const picked = await pickImage({ source, maxSize: 1600 }).catch(() => null);
    if (picked) setPhotos((list) => [...list, picked].slice(0, MAX_PHOTOS));
  };

  const close = async () => {
    if ((body.trim() || photos.length) && !(await confirm({ title: 'Discard this moment?', message: 'What you wrote won’t be saved.', confirmLabel: 'Discard', destructive: true }))) return;
    goBack('/moments');
  };

  const post = () =>
    create.mutate(
      { body: body.trim(), photos: photos.map((p) => p.uri) },
      {
        onSuccess: () => {
          toast.success('Moment posted');
          goBack('/moments');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  return (
    <Screen keyboard padded={false}>
      <View style={styles.top}>
        <IconButton icon={<X size={20} color={colors.text} />} label="Close" variant="plain" onPress={() => void close()} />
        <Text variant="subheading" style={styles.flex} center accessibilityRole="header">
          New moment
        </Text>
        <Button title="Post" size="sm" fullWidth={false} onPress={post} loading={create.isPending} disabled={!canPost} />
      </View>

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.compose}>
          <Avatar uri={profile?.photoUrl} name={profile?.displayName ?? 'You'} tint={profile?.photoTint} size={42} />
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="What’s happening around you?"
            placeholderTextColor={colors.textFaint}
            multiline
            autoFocus
            maxLength={MAX_LENGTH}
            style={styles.input}
            keyboardAppearance="dark"
            accessibilityLabel="Moment text"
            maxFontSizeMultiplier={1.6}
          />
        </View>
        {body.length > MAX_LENGTH * 0.8 ? (
          <Text variant="caption" tone="faint" style={styles.counter}>
            {body.length}/{MAX_LENGTH}
          </Text>
        ) : null}

        {photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
            {photos.map((photo, i) => (
              <View key={photo.uri} style={styles.photo}>
                <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                <IconButton
                  variant="glass"
                  size={30}
                  icon={<X size={16} color={colors.text} />}
                  label={`Remove photo ${i + 1}`}
                  onPress={() => setPhotos((list) => list.filter((p) => p.uri !== photo.uri))}
                  style={styles.remove}
                />
              </View>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.note}>
          <ShieldCheck size={16} color={colors.textFaint} />
          <Text variant="caption" tone="faint" style={styles.flex}>
            Seen by people within 50 km and by your followers. Location data in photos is removed before anyone sees them.
          </Text>
        </View>
      </ScrollView>

      <View style={styles.tools}>
        <PressableScale onPress={() => void add('library')} disabled={photos.length >= MAX_PHOTOS} style={styles.tool} accessibilityLabel="Add a photo">
          <ImagePlus size={22} color={photos.length >= MAX_PHOTOS ? colors.textFaint : colors.text} />
          <Text variant="callout" tone={photos.length >= MAX_PHOTOS ? 'faint' : 'default'}>
            Photo
          </Text>
        </PressableScale>
        <PressableScale onPress={() => void add('camera')} disabled={photos.length >= MAX_PHOTOS} style={styles.tool} accessibilityLabel="Take a photo">
          <Camera size={22} color={photos.length >= MAX_PHOTOS ? colors.textFaint : colors.text} />
          <Text variant="callout" tone={photos.length >= MAX_PHOTOS ? 'faint' : 'default'}>
            Camera
          </Text>
        </PressableScale>
        <Text variant="caption" tone="faint" style={styles.count}>
          {photos.length}/{MAX_PHOTOS}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
  compose: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.sm },
  input: { flex: 1, minHeight: 120, color: colors.text, fontFamily: fonts.regular, fontSize: 17, lineHeight: 24, textAlignVertical: 'top', paddingTop: spacing.sm },
  counter: { alignSelf: 'flex-end' },
  photos: { gap: spacing.sm },
  photo: { width: 132, height: 132, borderRadius: radii.md, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  remove: { position: 'absolute', top: spacing.xs, right: spacing.xs },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  tools: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  tool: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  count: { marginLeft: 'auto' },
});
