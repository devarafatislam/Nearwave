import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { create } from 'zustand';
import { Text } from './Text';
import { Button } from './Button';
import { colors, radii, spacing } from '@/theme/tokens';

interface DialogOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
}

interface DialogState {
  options: DialogOptions | null;
  resolve: ((confirmed: boolean) => void) | null;
  open: (options: DialogOptions) => Promise<boolean>;
  close: (confirmed: boolean) => void;
}

const useDialogStore = create<DialogState>((set, get) => ({
  options: null,
  resolve: null,
  open: (options) =>
    new Promise<boolean>((resolve) => {
      get().resolve?.(false);
      set({ options, resolve });
    }),
  close: (confirmed) => {
    get().resolve?.(confirmed);
    set({ options: null, resolve: null });
  },
}));

/** Promise-based confirm dialog: `if (await confirm({...})) doIt()`. */
export const confirm = (options: DialogOptions) => useDialogStore.getState().open(options);

/** Mounted once at the root. */
export function DialogHost() {
  const { options, close } = useDialogStore();
  if (!options) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={() => close(false)} statusBarTranslucent>
      <Animated.View entering={FadeIn.duration(160)} style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => close(false)} accessibilityLabel="Dismiss" />
        <Animated.View entering={ZoomIn.springify().damping(18)} style={styles.card} accessibilityViewIsModal>
          <Text variant="heading" center accessibilityRole="header">
            {options.title}
          </Text>
          <Text variant="body" tone="muted" center>
            {options.message}
          </Text>
          <View style={styles.actions}>
            <Button
              title={options.confirmLabel}
              variant={options.destructive ? 'danger' : 'primary'}
              size="md"
              onPress={() => close(true)}
            />
            <Button title={options.cancelLabel ?? 'Cancel'} variant="ghost" size="md" onPress={() => close(false)} />
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.backgroundRaised,
    borderRadius: radii.xl,
    padding: spacing.xxl,
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  actions: { marginTop: spacing.md, gap: spacing.xs },
});
