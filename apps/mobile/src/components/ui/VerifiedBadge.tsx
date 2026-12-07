import Svg, { Path } from 'react-native-svg';
import { colors } from '@/theme/tokens';

/** Scalloped check seal shown next to verified members' names. */
export function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel="Verified member">
      <Path
        fill={colors.verified}
        d="M12 1.5l2.4 1.8 3-.2 1 2.8 2.6 1.6-.7 2.9 1.2 2.7-2.1 2.1-.1 3-2.9.8-1.6 2.6-2.9-.8L12 22.5l-2.4-1.8-3 .2-1-2.8L3 16.5l.7-2.9L2.5 11l2.1-2.1.1-3 2.9-.8L9.2 2.5l2.9.8z"
      />
      <Path d="M8 12.2l2.6 2.6L16.2 9" stroke="#07070B" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
