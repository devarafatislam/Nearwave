import { useEffect, useEffectEvent, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { usePreventScreenCapture } from '@/lib/screenCapture';
import { Zap, X } from 'lucide-react-native';
import { IconButton, Text } from '@/components/ui';
import type { FlashPhoto } from '@/api/types';
import { colors, gradients, radii, spacing } from '@/theme/tokens';

const VIEW_SECONDS = 10;

interface FlashViewerProps {
  /** The photo to show, once loaded; null while closed. */
  photo: FlashPhoto | null;
  loading: boolean;
  visible: boolean;
  onClose: () => void;
}

/**
 * Shows a flash photo for ten seconds, then closes for good. Screen capture is blocked while it is
 * open (where the phone allows it), and the image only ever lives in memory: it is never cached.
 */
export function FlashViewer({ photo, loading, visible, onClose }: FlashViewerProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {visible ? <FlashContent photo={photo} loading={loading} onClose={onClose} /> : null}
    </Modal>
  );
}

function FlashContent({ photo, loading, onClose }: Omit<FlashViewerProps, 'visible'>) {
  usePreventScreenCapture('flash-photo');
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(1);
  const [left, setLeft] = useState(VIEW_SECONDS);
  // The countdown must not restart when the chat behind re-renders with a new callback.
  const timeUp = useEffectEvent(() => onClose());

  useEffect(() => {
    if (!photo) return;
    progress.set(withTiming(0, { duration: VIEW_SECONDS * 1000, easing: Easing.linear }));
    const started = Date.now();
    const tick = setInterval(() => {
      const remaining = VIEW_SECONDS - Math.floor((Date.now() - started) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        clearInterval(tick);
        timeUp();
      }
    }, 250);
    return () => clearInterval(tick);
  }, [photo, progress]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  return (
    <View style={styles.root}>
      {photo ? (
        <Image
          source={{ uri: `data:${photo.mimeType};base64,${photo.data}` }}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          cachePolicy="none"
          accessibilityLabel="Flash photo"
        />
      ) : loading ? (
        <ActivityIndicator color={colors.text} size="large" />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, bar]}>
            <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
        </View>
        <View style={styles.row}>
          <Zap size={16} color={colors.text} fill={colors.text} />
          <Text variant="caption" style={styles.flex}>
            {photo ? `Flash photo · closes in ${left}s` : 'Opening flash photo…'}
          </Text>
          <IconButton variant="glass" icon={<X size={20} color={colors.text} />} label="Close flash photo" onPress={onClose} />
        </View>
      </View>

      <Text variant="caption" tone="muted" center style={[styles.note, { bottom: insets.bottom + spacing.lg }]}>
        Opens once. Screenshots and screen recording are blocked where your phone allows it.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, gap: spacing.sm },
  track: { height: 3, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  fill: { height: 3, borderRadius: radii.pill, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  note: { position: 'absolute', left: spacing.xl, right: spacing.xl },
});
