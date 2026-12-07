import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { create } from 'zustand';
import { Text } from './Text';
import { colors, radii, shadows, spacing } from '@/theme/tokens';

interface ToastState {
  message: string | null;
  tone: 'error' | 'success';
  id: number;
  show: (message: string, tone?: 'error' | 'success') => void;
  hide: () => void;
}

const useToastStore = create<ToastState>((set) => ({
  message: null,
  tone: 'success',
  id: 0,
  show: (message, tone = 'success') => set((s) => ({ message, tone, id: s.id + 1 })),
  hide: () => set({ message: null }),
}));

export const toast = {
  success: (message: string) => useToastStore.getState().show(message, 'success'),
  error: (message: string) => useToastStore.getState().show(message, 'error'),
};

/** Mounted once at the root; announces itself to screen readers. */
export function ToastHost() {
  const { message, tone, id, hide } = useToastStore();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(hide, 3200);
    return () => clearTimeout(timer);
  }, [message, id, hide]);
  if (!message) return null;
  const Icon = tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + spacing.sm }]}>
      <Animated.View key={id} entering={FadeInUp.springify().damping(18)} exiting={FadeOutUp.duration(180)} style={styles.toast} accessibilityLiveRegion="assertive" accessibilityRole="alert">
        <Icon size={18} color={tone === 'error' ? colors.danger : colors.online} />
        <Text variant="callout" style={styles.text}>
          {message}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center', zIndex: 1000 },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 460,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    ...shadows.card,
  },
  text: { flexShrink: 1 },
});
