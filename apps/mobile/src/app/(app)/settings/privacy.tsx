import { StyleSheet, View } from 'react-native';
import { CheckCheck, Clock, Eye, Footprints, Ruler, UserRound } from 'lucide-react-native';
import { Header, ListGroup, ListRow, Screen, Segmented, Skeleton, Text, Toggle, toast } from '@/components/ui';
import { usePrivacy, useUpdatePrivacy } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { MessagePolicy, PrivacySettings } from '@/api/types';
import { colors, radii, spacing } from '@/theme/tokens';

const POLICIES: { value: MessagePolicy; label: string }[] = [
  { value: 'EVERYONE', label: 'Everyone' },
  { value: 'VERIFIED_ONLY', label: 'Verified' },
  { value: 'NOBODY', label: 'Nobody' },
];

type BooleanSetting = 'discoverable' | 'showDistance' | 'showAge' | 'showOnlineStatus' | 'showReadReceipts' | 'shareVisits';

export default function Privacy() {
  const privacy = usePrivacy();
  const update = useUpdatePrivacy();
  const p = privacy.data;

  const set = (patch: Partial<PrivacySettings>) => update.mutate(patch, { onError: (e) => toast.error(errorMessage(e)) });
  const toggle = (key: BooleanSetting, title: string, subtitle: string, icon: React.ReactNode) =>
    p ? <ListRow title={title} subtitle={subtitle} icon={icon} trailing={<Toggle value={p[key]} onChange={(v) => set({ [key]: v })} label={title} />} /> : null;

  return (
    <Screen scroll>
      <Header title="Privacy" />
      {!p ? (
        <View style={styles.loading}>
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} height={64} radius={radii.md} />
          ))}
        </View>
      ) : (
        <View style={styles.groups}>
          <ListGroup title="On your profile">
            {toggle('discoverable', 'Show me in Nearby', 'Off: you can browse without appearing', <Eye size={18} color={colors.textSecondary} />)}
            {toggle('showDistance', 'Show my distance', 'Always rounded, never exact', <Ruler size={18} color={colors.textSecondary} />)}
            {toggle('showAge', 'Show my age', 'Your date of birth is never shown', <UserRound size={18} color={colors.textSecondary} />)}
          </ListGroup>

          <ListGroup title="Activity" footer="Read receipts and visits work both ways: if you turn yours off, you won’t see other people’s either.">
            {toggle('showOnlineStatus', 'Show when I’m online', 'Others see “Online now” or when you were last active', <Clock size={18} color={colors.textSecondary} />)}
            {toggle('showReadReceipts', 'Read receipts', 'Let people see when you’ve read their messages', <CheckCheck size={18} color={colors.textSecondary} />)}
            {toggle('shareVisits', 'Share profile visits', 'See who viewed you, and appear in their visitors', <Footprints size={18} color={colors.textSecondary} />)}
          </ListGroup>

          <View style={styles.policy}>
            <Text variant="overline" tone="muted" style={styles.policyTitle}>
              Who can message you
            </Text>
            <Segmented accessibilityLabel="Who can message you" options={POLICIES} value={p.whoCanMessage} onChange={(whoCanMessage) => set({ whoCanMessage })} />
            <Text variant="caption" tone="faint" style={styles.policyTitle}>
              {p.whoCanMessage === 'EVERYONE'
                ? 'Anyone who can see your profile can message you directly. Block or report anyone who bothers you.'
                : p.whoCanMessage === 'VERIFIED_ONLY'
                  ? 'Only verified members can start a new chat with you.'
                  : 'Nobody new can message you. Existing chats keep working.'}
            </Text>
          </View>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { gap: spacing.sm },
  groups: { gap: spacing.xl, paddingBottom: spacing.xl },
  policy: { gap: spacing.sm },
  policyTitle: { marginHorizontal: spacing.xs },
});
