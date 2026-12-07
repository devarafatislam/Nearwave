import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, PressableScale, Text, VerifiedBadge } from '@/components/ui';
import { useOnline } from '@/api/realtime';
import type { UserCard } from '@/api/types';
import { colors, spacing } from '@/theme/tokens';

interface PersonRowProps {
  user: UserCard;
  subtitle?: string | null;
  /** Small text on the right of the name line (a time). */
  meta?: string;
  trailing?: ReactNode;
  /** Brand ring around the photo (something new from this person). */
  highlight?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}

/** A person in a list: photo with live online dot, name, age, verified badge and a detail line. */
export function PersonRow({ user, subtitle, meta, trailing, highlight, onPress, children }: PersonRowProps) {
  const online = useOnline(user.id, user.online);
  const name = user.age !== null ? `${user.displayName}, ${user.age}` : user.displayName;
  const main = (
    <>
      <Avatar uri={user.photoUrl} name={user.displayName} tint={user.photoTint} size={56} online={online} ring={highlight} />
      <View style={styles.text}>
        <View style={styles.nameLine}>
          <Text variant="subheading" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
          {user.verified ? <VerifiedBadge size={15} /> : null}
          {meta ? (
            <Text variant="caption" tone="faint" style={styles.meta}>
              {meta}
            </Text>
          ) : null}
        </View>
        {subtitle ? (
          <Text variant="callout" tone="muted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row}>
        {main}
        {trailing}
      </View>
    );
  }
  // The buttons on the right sit beside the pressable area, never inside it (a button inside a
  // button is invalid on the web and steals taps on phones).
  return (
    <View style={styles.row}>
      <PressableScale onPress={onPress} scaleTo={0.985} style={styles.press} accessibilityLabel={`${name}${subtitle ? `, ${subtitle}` : ''}`}>
        {main}
      </PressableScale>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  press: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  name: { flexShrink: 1 },
  meta: { marginLeft: 'auto' },
});
