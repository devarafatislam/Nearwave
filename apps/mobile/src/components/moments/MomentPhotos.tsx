import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import type { MomentPhoto } from '@/api/types';
import { colors, radii } from '@/theme/tokens';

const GAP = 3;

interface MomentPhotosProps {
  photos: MomentPhoto[];
  /** Width available to the photos. */
  width: number;
  onOpen: (url: string) => void;
}

/**
 * Up to four photos: one keeps (most of) its own shape, two sit side by side, three get one large
 * and two small, four make a square grid.
 */
export function MomentPhotos({ photos, width, onOpen }: MomentPhotosProps) {
  if (photos.length === 0) return null;

  if (photos.length === 1) {
    const photo = photos[0]!;
    const ratio = Math.min(1.6, Math.max(0.8, photo.width / Math.max(1, photo.height)));
    return (
      <View style={styles.frame}>
        <Tile photo={photo} width={width} height={width / ratio} onOpen={onOpen} />
      </View>
    );
  }

  if (photos.length === 3) {
    const big = Math.round((width - GAP) * 0.62);
    const small = width - GAP - big;
    const smallH = (big - GAP) / 2;
    return (
      <View style={[styles.frame, styles.row]}>
        <Tile photo={photos[0]!} width={big} height={big} onOpen={onOpen} />
        <View style={styles.column}>
          <Tile photo={photos[1]!} width={small} height={smallH} onOpen={onOpen} />
          <Tile photo={photos[2]!} width={small} height={smallH} onOpen={onOpen} />
        </View>
      </View>
    );
  }

  const side = (width - GAP) / 2;
  return (
    <View style={[styles.frame, styles.grid]}>
      {photos.slice(0, 4).map((photo, i) => (
        <Tile key={i} photo={photo} width={side} height={side} onOpen={onOpen} />
      ))}
    </View>
  );
}

function Tile({ photo, width, height, onOpen }: { photo: MomentPhoto; width: number; height: number; onOpen: (url: string) => void }) {
  return (
    <Pressable
      onPress={() => photo.url && onOpen(photo.url)}
      accessibilityRole="imagebutton"
      accessibilityLabel="Photo. Tap to view full screen"
      style={{ width, height, backgroundColor: photo.tint ?? colors.surfaceHigh }}
    >
      {photo.url ? <Image source={{ uri: photo.url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} cachePolicy="memory-disk" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radii.md, overflow: 'hidden' },
  row: { flexDirection: 'row', gap: GAP },
  column: { gap: GAP },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
});
