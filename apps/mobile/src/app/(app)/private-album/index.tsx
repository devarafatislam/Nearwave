import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { ArrowLeft, ArrowRight, Camera, Expand, ImagePlus, Lock, Plus, Trash2, Users } from 'lucide-react-native';
import { ListGroup, ListRow, PressableScale, Header, Screen, Sheet, Skeleton, Text, confirm, toast } from '@/components/ui';
import { PrivatePhotoViewer } from '@/components/privateAlbum/PrivatePhotoViewer';
import { SHEET_CLOSE_MS } from '@/components/safety/SafetySheet';
import { useBadges } from '@/api/hooks';
import { useAddPrivatePhotos, useDeletePrivatePhoto, usePrivatePhotos, useReorderPrivatePhotos } from '@/api/privateAlbum';
import { errorMessage } from '@/api/client';
import { pickImage, pickImages } from '@/lib/images';
import { colors, radii, spacing } from '@/theme/tokens';

const MAX_PHOTOS = 12;
const COLUMNS = 3;
const GAP = spacing.sm;

/**
 * Your private album: up to 12 photos that everyone else sees blurred. Only the people you
 * approve (from "Requests & access") can open them.
 */
export default function PrivateAlbumScreen() {
  const { width } = useWindowDimensions();
  const photos = usePrivatePhotos();
  const badges = useBadges();
  const add = useAddPrivatePhotos();
  const remove = useDeletePrivatePhoto();
  const reorder = useReorderPrivatePhotos();
  const [selected, setSelected] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const size = Math.floor((width - spacing.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  const list = photos.data ?? [];
  const free = MAX_PHOTOS - list.length;
  const requests = badges.data?.albumRequests ?? 0;

  const choose = async (source: 'library' | 'camera') => {
    setAdding(false);
    // iOS can't present the picker while the sheet is still sliding away.
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    const picked =
      source === 'library'
        ? await pickImages({ limit: free }).catch(() => [])
        : await pickImage({ source: 'camera' })
            .then((one) => (one ? [one] : []))
            .catch(() => []);
    if (!picked.length) return;
    add.mutate(
      picked.map((p) => p.uri),
      {
        onSuccess: () => toast.success(picked.length === 1 ? 'Private photo added' : `${picked.length} private photos added`),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  const act = async (action: 'view' | 'earlier' | 'later' | 'delete') => {
    const index = selected;
    setSelected(null);
    if (index === null || !list[index]) return;
    if (action === 'view') {
      setTimeout(() => setViewing(index), SHEET_CLOSE_MS);
      return;
    }
    if (action === 'delete') {
      const ok = await confirm({ title: 'Remove this private photo?', message: 'It’s deleted for good, for everyone.', confirmLabel: 'Remove', destructive: true });
      if (ok) remove.mutate(list[index].id, { onError: (e) => toast.error(errorMessage(e)) });
      return;
    }
    const target = action === 'earlier' ? index - 1 : index + 1;
    if (target < 0 || target >= list.length) return;
    const ids = list.map((p) => p.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved!);
    reorder.mutate(ids, { onError: (e) => toast.error(errorMessage(e)) });
  };

  return (
    <Screen scroll>
      <Header title="Private photos" subtitle={`${list.length} of ${MAX_PHOTOS}`} />
      <View style={styles.body}>
        <View style={styles.intro}>
          <Lock size={18} color={colors.accent} />
          <Text variant="callout" tone="secondary" style={styles.flex}>
            Everyone sees these blurred. Only people you approve can open them, and you can take access back any time.
          </Text>
        </View>

        <ListGroup>
          <ListRow
            title="Requests & access"
            subtitle={requests ? `${requests} waiting for your answer` : 'Who asked, and who can see them'}
            icon={<Users size={18} color={requests ? colors.accent : colors.textSecondary} />}
            onPress={() => router.push('/private-album/access')}
          />
        </ListGroup>

        {photos.isPending ? (
          <View style={styles.grid}>
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} width={size} height={size} radius={radii.md} />
            ))}
          </View>
        ) : (
          <View style={styles.grid}>
            {list.map((photo, i) => (
              <PressableScale
                key={photo.id}
                onPress={() => setSelected(i)}
                style={[styles.slot, { width: size, height: size, backgroundColor: photo.tint ?? colors.surfaceHigh }]}
                accessibilityLabel={`Private photo ${i + 1}. Tap for options`}
              >
                <Image
                  source={photo.url ? { uri: photo.url } : { uri: photo.preview }}
                  placeholder={{ uri: photo.preview }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  cachePolicy="memory"
                  transition={150}
                />
                <View style={styles.position}>
                  <Text variant="caption" style={styles.positionText}>
                    {i + 1}
                  </Text>
                </View>
              </PressableScale>
            ))}
            {free > 0 ? (
              <PressableScale
                onPress={() => setAdding(true)}
                disabled={add.isPending}
                style={[styles.slot, styles.empty, { width: size, height: size }]}
                accessibilityLabel="Add private photos"
              >
                {add.isPending ? <ActivityIndicator color={colors.textMuted} /> : <Plus size={24} color={colors.text} />}
              </PressableScale>
            ) : null}
          </View>
        )}

        <Text variant="caption" tone="faint" center>
          Only post photos of yourself or of adults who agreed to be shared. Location data is removed from every photo. Photos that break the
          community guidelines are removed and can get an account suspended.
        </Text>
      </View>

      <Sheet visible={selected !== null} onClose={() => setSelected(null)} title="Private photo">
        <View style={styles.sheet}>
          <ListGroup>
            <ListRow title="View" icon={<Expand size={18} color={colors.text} />} onPress={() => void act('view')} />
            {selected !== null && selected > 0 ? (
              <ListRow title="Move earlier" icon={<ArrowLeft size={18} color={colors.text} />} onPress={() => void act('earlier')} />
            ) : null}
            {selected !== null && selected < list.length - 1 ? (
              <ListRow title="Move later" icon={<ArrowRight size={18} color={colors.text} />} onPress={() => void act('later')} />
            ) : null}
            <ListRow title="Remove photo" destructive icon={<Trash2 size={18} color={colors.danger} />} onPress={() => void act('delete')} />
          </ListGroup>
        </View>
      </Sheet>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add private photos">
        <View style={styles.sheet}>
          <ListGroup>
            <ListRow
              title="Choose from library"
              subtitle={free > 1 ? `Pick up to ${free}` : 'Pick one'}
              icon={<ImagePlus size={18} color={colors.text} />}
              onPress={() => void choose('library')}
            />
            <ListRow title="Take a photo" icon={<Camera size={18} color={colors.text} />} onPress={() => void choose('camera')} />
          </ListGroup>
        </View>
      </Sheet>

      <PrivatePhotoViewer photos={list} index={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.xl },
  intro: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  flex: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  slot: { borderRadius: radii.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  empty: { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  position: {
    position: 'absolute',
    left: spacing.xs + 2,
    top: spacing.xs + 2,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  positionText: { fontSize: 11 },
  sheet: { paddingBottom: spacing.sm },
});
