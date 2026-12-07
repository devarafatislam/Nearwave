import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Flag, History, ShieldAlert, Users } from 'lucide-react-native';
import { Header, ListGroup, ListRow, Screen, Skeleton, Text } from '@/components/ui';
import { useAdminStats } from '@/api/admin';
import { colors, radii, spacing } from '@/theme/tokens';

/** Admin home: the numbers that matter, and the way into reports, members and the audit trail. */
export default function AdminHome() {
  const stats = useAdminStats();
  const s = stats.data;
  const tiles = s
    ? [
        { label: 'Open reports', value: s.openReports, tone: s.openReports ? colors.accent : colors.text },
        { label: 'Members', value: s.users, tone: colors.text },
        { label: 'New today', value: s.newToday, tone: colors.text },
        { label: 'Active today', value: s.activeToday, tone: colors.online },
        { label: 'Suspended', value: s.suspended, tone: colors.warning },
        { label: 'Banned', value: s.banned, tone: colors.danger },
      ]
    : [];

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Admin panel" subtitle="Moderation & members" />
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={stats.isRefetching} onRefresh={() => void stats.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
      >
        <View style={styles.grid}>
          {s
            ? tiles.map((tile) => (
                <View key={tile.label} style={styles.tile}>
                  <Text variant="title" style={{ color: tile.tone }}>
                    {tile.value.toLocaleString()}
                  </Text>
                  <Text variant="caption" tone="muted">
                    {tile.label}
                  </Text>
                </View>
              ))
            : Array.from({ length: 6 }, (_, i) => <Skeleton key={i} width="31%" height={76} radius={radii.lg} />)}
        </View>

        <ListGroup>
          <ListRow
            title="Reports"
            subtitle={s?.openReports ? `${s.openReports} waiting for review` : 'The review queue'}
            icon={<Flag size={18} color={s?.openReports ? colors.accent : colors.textSecondary} />}
            onPress={() => router.push('/admin/reports')}
          />
          <ListRow title="Members" subtitle="Search, open any account, suspend or ban" icon={<Users size={18} color={colors.textSecondary} />} onPress={() => router.push('/admin/users')} />
          <ListRow title="Audit trail" subtitle="Every admin view and action" icon={<History size={18} color={colors.textSecondary} />} onPress={() => router.push('/admin/audit')} />
        </ListGroup>

        <View style={styles.note}>
          <ShieldAlert size={16} color={colors.textMuted} />
          <Text variant="caption" tone="muted" style={styles.flex}>
            Opening a member’s account, photos or chats is recorded in the audit trail with your name. Only open what a report or a legal request needs.
            Exact locations are never shown, not even here.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.xl },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, justifyContent: 'space-between' },
  tile: {
    width: '31%',
    padding: spacing.md,
    gap: 2,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surface },
  flex: { flex: 1 },
});
