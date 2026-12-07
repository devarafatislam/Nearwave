import { StyleSheet, View } from 'react-native';
import { BrandMark } from './BrandMark';
import { Text } from './Text';
import { fonts, spacing } from '@/theme/tokens';

/** The mark and the lowercase serif name, for the top of the main tabs. */
export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel="Nearwave">
      <BrandMark size={size} />
      <Text style={[styles.name, { fontSize: size * 1.05, lineHeight: size * 1.15 }]}>nearwave</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  name: { fontFamily: fonts.display, letterSpacing: -0.4 },
});
