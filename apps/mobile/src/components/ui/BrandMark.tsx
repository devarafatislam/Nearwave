import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { palette } from '@/theme/tokens';

/**
 * The Nearwave mark: a dot (you) with two concentric "wave" arcs radiating out:
 * presence spreading to the people around you.
 */
export function BrandMark({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="Nearwave">
      <Defs>
        <LinearGradient id="nw" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={palette.ember} />
          <Stop offset="0.55" stopColor={palette.rose} />
          <Stop offset="1" stopColor={palette.violet} />
        </LinearGradient>
      </Defs>
      <Circle cx="24" cy="40" r="7" fill="url(#nw)" />
      <Path d="M24 22a18 18 0 0 1 18 18" stroke="url(#nw)" strokeWidth="6" strokeLinecap="round" fill="none" />
      <Path d="M24 8a32 32 0 0 1 32 32" stroke="url(#nw)" strokeWidth="6" strokeLinecap="round" fill="none" opacity="0.55" />
    </Svg>
  );
}
