import { Modal, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { IconButton } from '@/components/ui';
import { colors, spacing } from '@/theme/tokens';

/** Full-screen photo from a chat. */
export function ImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={uri !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root}>
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel="Photo" /> : null}
        <IconButton
          variant="glass"
          icon={<X size={22} color={colors.text} />}
          label="Close photo"
          onPress={onClose}
          style={{ position: 'absolute', top: insets.top + spacing.sm, right: spacing.lg }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
});
