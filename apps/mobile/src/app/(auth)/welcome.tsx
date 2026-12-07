import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPin } from 'lucide-react-native';
import { Button, Text, Wordmark } from '@/components/ui';
import { colors, gradients, palette, radii, spacing } from '@/theme/tokens';

const TILES: { colors: readonly [string, string]; distance: string; online: boolean }[] = [
  { colors: [palette.ember, palette.rose], distance: '300 m', online: true },
  { colors: [palette.violet, palette.sky], distance: '2 km', online: false },
  { colors: [palette.rose, palette.violet], distance: '800 m', online: true },
  { colors: ['#3DF5A8', palette.sky], distance: '5 km', online: false },
  { colors: [palette.amber, palette.ember], distance: '1 km', online: true },
  { colors: ['#C471F5', '#FA71CD'], distance: '3 km', online: false },
];
const PER_COLUMN = 4;
const GAP = 8;

/**
 * Welcome: a slowly drifting grid of (abstract) people nearby behind the brand, so the first thing
 * anyone sees is what the app is: the community around you.
 */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const tileW = (width - GAP * 4) / 3;
  const tileH = tileW * 1.25;

  return (
    <View style={styles.root}>
      <View style={[styles.mosaic, { paddingHorizontal: GAP }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[0, 1, 2].map((column) => (
          <Column key={column} index={column} tileW={tileW} tileH={tileH} />
        ))}
      </View>
      <LinearGradient colors={['rgba(7,7,11,0.15)', 'rgba(7,7,11,0.55)', colors.background]} locations={[0, 0.35, 0.62]} style={StyleSheet.absoluteFill} pointerEvents="none" />

      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <Wordmark size={30} />
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg, minHeight: height * 0.5 }]}>
        <Animated.View entering={FadeInDown.delay(150).duration(600)} style={styles.copy}>
          <LinearGradient colors={gradients.pride} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.stripe} />
          <Text variant="hero" accessibilityRole="header">
            Your community,{'\n'}
            <Text variant="hero" style={styles.italic}>
              right around you.
            </Text>
          </Text>
          <Text variant="body" tone="secondary" style={styles.lede}>
            A safe, inclusive place for LGBTQ+ people to meet nearby: see who’s around, share moments, and chat when you both say hello.
          </Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(450).duration(500)} style={styles.actions}>
          <Button title="Join Nearwave" onPress={() => router.push('/register')} />
          <Button title="I already have an account" variant="secondary" onPress={() => router.push('/login')} />
          <Text variant="caption" tone="faint" center style={styles.legal}>
            Adults 18+ only. Your exact location is never shown to anyone.
          </Text>
        </Animated.View>
      </View>
    </View>
  );
}

function Column({ index, tileW, tileH }: { index: number; tileW: number; tileH: number }) {
  const reduceMotion = useReducedMotion();
  const loop = (tileH + GAP) * PER_COLUMN;
  const y = useSharedValue(index === 1 ? -loop / 2 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    const from = index === 1 ? -loop / 2 : 0;
    y.value = from;
    y.value = withRepeat(withTiming(from - loop, { duration: 38_000 + index * 6_000, easing: Easing.linear }), -1, false);
  }, [index, loop, reduceMotion, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  // Two identical runs of tiles, so the loop jumps back to an identical frame.
  const tiles = Array.from({ length: PER_COLUMN * 3 }, (_, i) => TILES[(i % PER_COLUMN + index * 2) % TILES.length]!);

  return (
    <Animated.View style={[styles.column, style]}>
      {tiles.map((tile, i) => (
        <View key={i} style={[styles.tile, { width: tileW, height: tileH }]}>
          <LinearGradient colors={tile.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={[styles.head, { width: tileW * 0.38, height: tileW * 0.38, borderRadius: tileW * 0.19, top: tileH * 0.24 }]} />
          <View style={[styles.shoulders, { width: tileW * 0.78, height: tileH * 0.36, borderRadius: tileW * 0.4 }]} />
          {tile.online ? <View style={styles.online} /> : null}
          <View style={styles.distance}>
            <MapPin size={10} color="#fff" strokeWidth={2.5} />
            <Text variant="caption" style={styles.distanceText}>
              {tile.distance}
            </Text>
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  mosaic: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: GAP, overflow: 'hidden', opacity: 0.85 },
  column: { gap: GAP },
  tile: { borderRadius: radii.md, overflow: 'hidden', alignItems: 'center' },
  head: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.28)' },
  shoulders: { position: 'absolute', bottom: -12, backgroundColor: 'rgba(255,255,255,0.24)' },
  online: { position: 'absolute', top: 8, left: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.online, borderWidth: 1.5, borderColor: 'rgba(7,7,11,0.6)' },
  distance: { position: 'absolute', left: 8, bottom: 7, flexDirection: 'row', alignItems: 'center', gap: 3 },
  distanceText: { color: '#fff', fontSize: 11, lineHeight: 13 },
  top: { paddingHorizontal: spacing.xl },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, justifyContent: 'flex-end', paddingHorizontal: spacing.xl, gap: spacing.xl },
  copy: { gap: spacing.md },
  stripe: { width: 64, height: 4, borderRadius: radii.pill },
  italic: { fontFamily: 'InstrumentSerif_400Regular_Italic' },
  lede: { maxWidth: 360 },
  actions: { gap: spacing.sm },
  legal: { marginTop: spacing.xs },
});
