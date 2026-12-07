import { useState } from 'react';
import { ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Image } from 'expo-image';
import { colors, radii, spacing } from '@/theme/tokens';

interface PhotoCarouselProps {
  photos: { url: string; tint: string | null }[];
  width: number;
  height: number;
  name: string;
  /** Fallback colour behind the photos. */
  tint: string | null;
  /** Distance of the page dots from the top (clear of the status bar and buttons). */
  dotsTop?: number;
}

/** Swipeable profile photos with a segment bar per photo (the current one bright). */
export function PhotoCarousel({ photos, width, height, name, tint, dotsTop = spacing.sm }: PhotoCarouselProps) {
  const [page, setPage] = useState(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (next !== page) setPage(next);
  };

  return (
    <View style={{ width, height, backgroundColor: tint ?? colors.surfaceHigh }}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        scrollEnabled={photos.length > 1}
        accessibilityLabel={photos.length > 1 ? `${photos.length} photos of ${name}. Swipe to see more` : `Photo of ${name}`}
      >
        {photos.map((photo, i) => (
          <View key={`${photo.url}-${i}`} style={{ width, height, backgroundColor: photo.tint ?? tint ?? colors.surfaceHigh }}>
            <Image source={{ uri: photo.url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={220} cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
          </View>
        ))}
      </ScrollView>
      {photos.length > 1 ? (
        <View style={[styles.dots, { top: dotsTop }]} pointerEvents="none">
          {photos.map((photo, i) => (
            <View key={`${photo.url}-dot-${i}`} style={[styles.dot, i === page && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dots: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 3, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.35)' },
  dotActive: { backgroundColor: '#fff' },
});
