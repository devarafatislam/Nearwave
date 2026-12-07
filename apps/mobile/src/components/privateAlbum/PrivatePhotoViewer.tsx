import { useState } from 'react';
import { FlatList, Modal, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { usePreventScreenCapture } from '@/lib/screenCapture';
import { Lock, X } from 'lucide-react-native';
import { IconButton, Text } from '@/components/ui';
import type { PrivatePhoto } from '@/api/types';
import { colors, spacing } from '@/theme/tokens';

interface PrivatePhotoViewerProps {
  photos: PrivatePhoto[];
  /** The photo to open on; null while closed. */
  index: number | null;
  onClose: () => void;
}

/**
 * Full-screen private photos, swipeable. Screen capture is blocked while it is open (where the
 * phone allows it), and the photos are kept in memory only, never in the disk cache.
 */
export function PrivatePhotoViewer({ photos, index, onClose }: PrivatePhotoViewerProps) {
  const visible = index !== null && photos.length > 0;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? <ViewerContent photos={photos} start={Math.min(index, photos.length - 1)} onClose={onClose} /> : null}
    </Modal>
  );
}

function ViewerContent({ photos, start, onClose }: { photos: PrivatePhoto[]; start: number; onClose: () => void }) {
  usePreventScreenCapture('private-photos');
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [current, setCurrent] = useState(start);

  return (
    <View style={styles.root}>
      <FlatList
        data={photos}
        keyExtractor={(photo) => photo.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={start}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
        onScroll={(e) => setCurrent(Math.round(e.nativeEvent.contentOffset.x / width))}
        scrollEventThrottle={100}
        renderItem={({ item }) => (
          <View style={{ width, height }}>
            <Image
              source={item.url ? { uri: item.url } : { uri: item.preview }}
              placeholder={{ uri: item.preview }}
              blurRadius={item.url ? 0 : 30}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory"
              transition={150}
              accessibilityLabel="Private photo"
            />
          </View>
        )}
      />

      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.counter}>
          <Lock size={14} color={colors.text} />
          <Text variant="caption">
            Private · {Math.min(current, photos.length - 1) + 1} / {photos.length}
          </Text>
        </View>
        <IconButton variant="glass" icon={<X size={22} color={colors.text} />} label="Close private photos" onPress={onClose} />
      </View>

      <Text variant="caption" tone="muted" center style={[styles.note, { bottom: insets.bottom + spacing.lg }]}>
        Shared with you privately. Screenshots and screen recording are blocked where your phone allows it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counter: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)' },
  note: { position: 'absolute', left: spacing.xl, right: spacing.xl },
});
