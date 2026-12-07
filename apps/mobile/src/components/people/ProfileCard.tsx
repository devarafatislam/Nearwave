import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { MapPin } from 'lucide-react-native';
import { PressableScale, StatusDot, Text, VerifiedBadge } from '@/components/ui';
import { useOnline } from '@/api/realtime';
import type { UserCard } from '@/api/types';
import { activityLabel } from '@/lib/format';
import { colors, gradients, radii, spacing } from '@/theme/tokens';

export type GridDensity = 'cards' | 'dense';

interface ProfileCardProps {
  user: UserCard;
  width: number;
  density: GridDensity;
  /** Position in the list: only the first screenful animates in. */
  index: number;
  onPress: (user: UserCard) => void;
}

/**
 * A person in the Nearby grid. "dense" (the default) is a square photo tile, three to a row, with
 * name, age and the rounded distance, for scanning a lot of people quickly; "cards" is a larger
 * 3:4 portrait with a line of bio.
 */
export const ProfileCard = memo(function ProfileCard({ user, width, density, index, onPress }: ProfileCardProps) {
  const online = useOnline(user.id, user.online);
  const dense = density === 'dense';
  const height = dense ? width : width * (4 / 3);
  const label = [user.displayName, user.age !== null ? `${user.age}` : null].filter(Boolean).join(', ');
  const activity = activityLabel(online, user.lastActiveAt);
  const a11y = [label, user.verified ? 'verified' : null, user.distance?.label ? `${user.distance.label} away` : null, activity]
    .filter(Boolean)
    .join(', ');

  return (
    <Animated.View entering={index < 12 ? FadeIn.delay(index * 35).duration(320) : undefined}>
      <PressableScale
        onPress={() => onPress(user)}
        scaleTo={0.97}
        accessibilityLabel={a11y}
        accessibilityHint="Opens their profile"
        style={[styles.card, { width, height, borderRadius: dense ? 6 : radii.lg, backgroundColor: user.photoTint ?? colors.surfaceHigh }]}
      >
        {user.photoUrl ? (
          <Image
            source={{ uri: user.photoUrl }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={200}
            cachePolicy="memory-disk"
            recyclingKey={user.id}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={styles.initialWrap}>
            <Text variant="display" style={{ opacity: 0.6 }}>
              {user.displayName.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}
        <LinearGradient colors={gradients.photoScrim} style={[styles.scrim, { height: dense ? '55%' : '50%' }]} />

        <View style={styles.topRow}>
          {online ? (
            dense ? (
              <StatusDot online size={10} />
            ) : (
              <View style={styles.onlinePill}>
                <StatusDot online size={7} />
                <Text variant="caption" style={styles.onlineText}>
                  Online
                </Text>
              </View>
            )
          ) : (
            <View />
          )}
          {user.verified ? <VerifiedBadge /> : null}
        </View>

        <View style={[styles.bottom, dense && styles.bottomDense]}>
          <Text variant={dense ? 'caption' : 'subheading'} numberOfLines={1} style={dense ? styles.denseName : styles.name}>
            {label}
          </Text>
          {!dense && user.bio ? (
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {user.bio}
            </Text>
          ) : null}
          {user.distance ? (
            <View style={[styles.distance, dense && styles.distanceDense]}>
              <MapPin size={dense ? 10 : 12} color={colors.text} strokeWidth={2.4} />
              <Text variant="caption" style={dense ? styles.denseText : styles.distanceText}>
                {user.distance.label}
              </Text>
            </View>
          ) : null}
        </View>
      </PressableScale>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  initialWrap: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: spacing.sm },
  onlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    height: 22,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(7,7,11,0.55)',
  },
  onlineText: { color: colors.online, fontSize: 11 },
  bottom: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.md, gap: 2 },
  bottomDense: { left: spacing.xs + 2, right: spacing.xs + 2, bottom: spacing.xs + 1, gap: 0 },
  name: { color: colors.text },
  denseName: { color: colors.text, fontFamily: 'InterTight_600SemiBold', fontSize: 12, lineHeight: 15 },
  distance: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  distanceDense: { marginTop: 0, opacity: 0.85 },
  distanceText: { color: colors.text, opacity: 0.9 },
  denseText: { color: colors.text, fontSize: 11, lineHeight: 14 },
});
