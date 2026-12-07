import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Text } from './Text';
import { StatusDot } from './StatusDot';
import { colors, gradients } from '@/theme/tokens';

export interface AvatarProps {
  uri: string | null | undefined;
  name: string;
  tint?: string | null;
  size?: number;
  online?: boolean;
  /** Gradient ring, e.g. for a new wave or an unread request. */
  ring?: boolean;
}

/** Round profile photo with a tint placeholder, optional brand ring and online dot. */
export function Avatar({ uri, name, tint, size = 48, online = false, ring = false }: AvatarProps) {
  const inner = ring ? size - 6 : size;
  const photo = (
    <View style={[styles.photo, { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: tint ?? colors.surfaceHigh }]}>
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={220}
          cachePolicy="memory-disk"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text variant="subheading" style={{ fontSize: inner * 0.38, lineHeight: inner * 0.46 }}>
          {name.trim().charAt(0).toUpperCase() || '·'}
        </Text>
      )}
    </View>
  );
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${name}${online ? ', online' : ''}`}>
      {ring ? (
        <LinearGradient colors={gradients.brand} style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}>
          <View style={[styles.gap, { width: size - 3, height: size - 3, borderRadius: size / 2 }]}>{photo}</View>
        </LinearGradient>
      ) : (
        photo
      )}
      {online ? (
        <View style={[styles.dot, { right: size * 0.02, bottom: size * 0.02 }]}>
          <StatusDot online size={Math.max(10, size * 0.24)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
  gap: { backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute' },
});
