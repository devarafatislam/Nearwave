import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { Camera, ImagePlus, Plus, Star, Trash2 } from 'lucide-react-native';
import { ListGroup, ListRow, PressableScale, Sheet, Text, toast } from '@/components/ui';
import { useUploadPhoto } from '@/api/hooks';
import { useAddAlbumPhoto, useAlbum, useDeleteAlbumPhoto, useMakeMainPhoto } from '@/api/community';
import { errorMessage } from '@/api/client';
import type { AlbumPhoto } from '@/api/types';
import { SHEET_CLOSE_MS } from '@/components/safety/SafetySheet';
import { pickImage } from '@/lib/images';
import { colors, radii, spacing } from '@/theme/tokens';

const SLOTS = 6;
const GAP = spacing.sm;

/**
 * The profile photos: the main photo (shown everywhere) plus up to five more on the profile.
 * Tap an empty slot to add one; tap a photo to make it the main one or remove it.
 */
export function AlbumEditor({ horizontalPadding }: { horizontalPadding: number }) {
  const { width } = useWindowDimensions();
  const album = useAlbum();
  const add = useAddAlbumPhoto();
  const remove = useDeleteAlbumPhoto();
  const makeMain = useMakeMainPhoto();
  const replaceMain = useUploadPhoto();
  const [selected, setSelected] = useState<AlbumPhoto | null>(null);
  const [adding, setAdding] = useState<'main' | 'extra' | null>(null);
  const size = Math.floor((width - horizontalPadding * 2 - GAP * 2) / 3);
  const photos = album.data ?? [];
  const busy = add.isPending || replaceMain.isPending;

  const choose = async (source: 'library' | 'camera') => {
    const target = adding;
    setAdding(null);
    // iOS can't present the picker while the sheet is still sliding away.
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    const picked = await pickImage({ source, square: true, maxSize: 1350 }).catch(() => null);
    if (!picked) return;
    const done = { onSuccess: () => toast.success('Photo added'), onError: (e: unknown) => toast.error(errorMessage(e)) };
    if (target === 'main') replaceMain.mutate(picked.uri, { ...done, onSuccess: () => void album.refetch() });
    else add.mutate(picked.uri, done);
  };

  const act = (action: 'main' | 'delete' | 'replace') => {
    const photo = selected;
    setSelected(null);
    if (!photo) return;
    if (action === 'replace') {
      setTimeout(() => setAdding('main'), SHEET_CLOSE_MS);
      return;
    }
    const options = { onError: (e: unknown) => toast.error(errorMessage(e)) };
    if (action === 'main') makeMain.mutate(photo.id, options);
    else remove.mutate(photo.id, options);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.grid}>
        {Array.from({ length: SLOTS }, (_, i) => {
          const photo = photos[i];
          if (photo) {
            return (
              <PressableScale
                key={photo.id}
                onPress={() => setSelected(photo)}
                style={[styles.slot, { width: size, height: size * 1.25, backgroundColor: photo.tint ?? colors.surfaceHigh }]}
                accessibilityLabel={photo.isMain ? 'Main photo. Tap for options' : `Photo ${i + 1}. Tap for options`}
              >
                {photo.url ? <Image source={{ uri: photo.url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
                {photo.isMain ? (
                  <View style={styles.mainBadge}>
                    <Star size={11} color={colors.textOnAccent} fill={colors.textOnAccent} />
                    <Text variant="caption" tone="onAccent" style={styles.mainText}>
                      Main
                    </Text>
                  </View>
                ) : null}
              </PressableScale>
            );
          }
          const next = i === photos.length;
          return (
            <PressableScale
              key={`empty-${i}`}
              onPress={() => setAdding(photos.length === 0 ? 'main' : 'extra')}
              disabled={!next || busy || album.isPending}
              style={[styles.slot, styles.empty, { width: size, height: size * 1.25 }, !next && styles.emptyLater]}
              accessibilityLabel="Add a photo"
            >
              {next && busy ? <ActivityIndicator color={colors.textMuted} /> : <Plus size={22} color={next ? colors.text : colors.textFaint} />}
            </PressableScale>
          );
        })}
      </View>
      <Text variant="caption" tone="faint" center>
        Up to {SLOTS} photos. Location data in photos is removed before anyone sees them.
      </Text>

      <Sheet visible={selected !== null} onClose={() => setSelected(null)} title={selected?.isMain ? 'Main photo' : 'Photo'}>
        <View style={styles.sheet}>
          <ListGroup>
            {selected?.isMain ? (
              <ListRow title="Replace main photo" icon={<ImagePlus size={18} color={colors.text} />} onPress={() => act('replace')} />
            ) : (
              <>
                <ListRow title="Make main photo" subtitle="Shown in Nearby, chats and moments" icon={<Star size={18} color={colors.text} />} onPress={() => act('main')} />
                <ListRow title="Remove photo" destructive icon={<Trash2 size={18} color={colors.danger} />} onPress={() => act('delete')} />
              </>
            )}
          </ListGroup>
        </View>
      </Sheet>

      <Sheet visible={adding !== null} onClose={() => setAdding(null)} title="Add a photo">
        <View style={styles.sheet}>
          <ListGroup>
            <ListRow title="Choose from library" icon={<ImagePlus size={18} color={colors.text} />} onPress={() => void choose('library')} />
            <ListRow title="Take a photo" icon={<Camera size={18} color={colors.text} />} onPress={() => void choose('camera')} />
          </ListGroup>
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  slot: { borderRadius: radii.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  empty: { backgroundColor: colors.surface, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.borderStrong },
  emptyLater: { opacity: 0.45 },
  mainBadge: {
    position: 'absolute',
    left: spacing.xs + 2,
    bottom: spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    height: 22,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  mainText: { fontSize: 11 },
  sheet: { paddingBottom: spacing.sm },
});
