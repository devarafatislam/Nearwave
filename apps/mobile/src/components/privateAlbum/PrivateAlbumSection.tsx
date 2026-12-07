import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Lock, LockOpen } from 'lucide-react-native';
import { Button, PressableScale, Text, toast } from '@/components/ui';
import { usePrivateAlbum, useRequestAlbum } from '@/api/privateAlbum';
import { errorMessage } from '@/api/client';
import type { AlbumAccess, PrivatePhoto } from '@/api/types';
import { colors, radii, spacing } from '@/theme/tokens';
import { PrivatePhotoViewer } from './PrivatePhotoViewer';

const COLUMNS = 4;
const GAP = spacing.xs + 2;

interface PrivateAlbumSectionProps {
  userId: string;
  name: string;
  isSelf: boolean;
  album: { count: number; access: AlbumAccess; previews: string[] };
  /** Horizontal padding of the screen around this section, to size the grid. */
  horizontalPadding: number;
}

/**
 * The private album on a profile. Everyone sees how many photos there are, always blurred. Seeing
 * them takes a request the owner approves; only then does the server send real (short-lived) links.
 */
export function PrivateAlbumSection({ userId, name, isSelf, album, horizontalPadding }: PrivateAlbumSectionProps) {
  const { width } = useWindowDimensions();
  const granted = album.access === 'granted';
  const full = usePrivateAlbum(userId, granted && album.count > 0);
  const request = useRequestAlbum(userId);
  const [open, setOpen] = useState<number | null>(null);
  const size = Math.floor((width - horizontalPadding * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  if (album.count === 0) {
    if (!isSelf) return null;
    return (
      <View style={styles.section}>
        <Heading count={0} unlocked />
        <PressableScale onPress={() => router.push('/private-album')} style={styles.emptyCard} accessibilityLabel="Add private photos">
          <Lock size={18} color={colors.textSecondary} />
          <Text variant="callout" tone="secondary" style={styles.flex}>
            Add up to 12 private photos. Others see them blurred until you say yes.
          </Text>
        </PressableScale>
      </View>
    );
  }

  // With access, the real photos (once loaded); otherwise the blurred previews.
  const photos: PrivatePhoto[] | null = granted && full.data?.access === 'granted' ? full.data.photos : null;
  const tiles = photos ?? album.previews.map((preview, i) => ({ id: `preview-${i}`, url: null, preview, tint: null, width: 1, height: 1 }));

  const ask = () =>
    request.mutate(undefined, {
      onSuccess: ({ access }) =>
        toast.success(access === 'granted' ? `${name} has already shared their private photos with you` : `Request sent. ${name} decides who sees their private photos.`),
      onError: (e) => toast.error(errorMessage(e)),
    });

  let action: React.ReactNode = null;
  if (isSelf) {
    action = <Button title="Manage private photos" variant="secondary" size="md" onPress={() => router.push('/private-album')} />;
  } else if (album.access === 'none') {
    action = <Button title="Ask to see private photos" size="md" icon={<LockOpen size={16} color={colors.textOnAccent} />} onPress={ask} loading={request.isPending} />;
  } else if (album.access === 'pending') {
    action = <Button title="Request sent" variant="secondary" size="md" disabled accessibilityHint={`Waiting for ${name} to answer`} />;
  }

  return (
    <View style={styles.section}>
      <Heading count={album.count} unlocked={granted} />
      <View style={styles.grid}>
        {tiles.map((photo, i) => {
          const real = photo.url !== null;
          return (
            <PressableScale
              key={photo.id}
              onPress={real ? () => setOpen(i) : album.access === 'none' && !isSelf ? ask : undefined}
              disabled={!real && (album.access !== 'none' || isSelf)}
              style={[styles.tile, { width: size, height: size }]}
              accessibilityLabel={real ? `Private photo ${i + 1} of ${tiles.length}` : `Private photo ${i + 1}, locked`}
              scaleTo={0.96}
            >
              <Image
                source={{ uri: real ? photo.url! : photo.preview }}
                placeholder={{ uri: photo.preview }}
                blurRadius={real ? 0 : 18}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                cachePolicy={real ? 'memory' : 'memory-disk'}
                transition={150}
              />
              {real ? null : (
                <View style={styles.lock}>
                  <Lock size={16} color={colors.text} />
                </View>
              )}
            </PressableScale>
          );
        })}
      </View>
      {granted && !isSelf ? (
        <Text variant="caption" tone="faint">
          {name} shared these with you. Tap a photo to open it.
        </Text>
      ) : null}
      {action}
      <PrivatePhotoViewer photos={photos ?? []} index={open} onClose={() => setOpen(null)} />
    </View>
  );
}

function Heading({ count, unlocked }: { count: number; unlocked: boolean }) {
  const Icon = unlocked ? LockOpen : Lock;
  return (
    <View style={styles.heading}>
      <Icon size={14} color={colors.textMuted} />
      <Text variant="overline" tone="muted">
        Private photos{count ? ` · ${count}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { borderRadius: radii.md, overflow: 'hidden', backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  lock: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  flex: { flex: 1 },
});
