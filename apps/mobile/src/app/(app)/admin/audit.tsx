import { useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { History } from 'lucide-react-native';
import { EmptyState, Header, PressableScale, Screen, Skeleton, Text } from '@/components/ui';
import { AUDIT_LABELS } from '@/components/admin/labels';
import { useAdminAudit } from '@/api/admin';
import { errorMessage } from '@/api/client';
import { colors, radii, spacing } from '@/theme/tokens';

/** Every admin view and action, newest first; optionally for one member. */
export default function AdminAudit() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const audit = useAdminAudit(userId ?? null);
  const items = useMemo(() => audit.data?.pages.flatMap((p) => p.items) ?? [], [audit.data]);

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Audit trail" subtitle={userId ? 'For one member' : 'All admins'} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(e) => e.id}
        contentContainerStyle={styles.list}
        onEndReachedThreshold={0.5}
        onEndReached={() => audit.hasNextPage && !audit.isFetchingNextPage && void audit.fetchNextPage()}
        ListFooterComponent={audit.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={{ margin: spacing.lg }} /> : undefined}
        refreshControl={<RefreshControl refreshing={audit.isRefetching && !audit.isFetchingNextPage} onRefresh={() => void audit.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        ListEmptyComponent={
          audit.isPending ? (
            <View style={styles.gap}>
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} height={52} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<History size={34} color={colors.text} />}
              title={audit.isError ? 'Couldn’t load the audit trail' : 'Nothing yet'}
              message={audit.isError ? errorMessage(audit.error) : 'Admin views and actions are listed here.'}
            />
          )
        }
        renderItem={({ item }) => {
          const reason = typeof item.details.reason === 'string' ? item.details.reason : typeof item.details.note === 'string' ? item.details.note : null;
          const extra = Object.entries(item.details)
            .filter(([k]) => k !== 'reason' && k !== 'note')
            .map(([k, v]) => `${k}: ${String(v)}`)
            .join(' · ');
          return (
            <PressableScale
              onPress={item.targetUserId ? () => router.push(`/admin/users/${item.targetUserId}`) : undefined}
              disabled={!item.targetUserId}
              style={styles.row}
              accessibilityLabel={AUDIT_LABELS[item.action] ?? item.action}
              scaleTo={0.99}
            >
              <Text variant="bodyStrong">{AUDIT_LABELS[item.action] ?? item.action}</Text>
              <Text variant="caption" tone="muted">
                {new Date(item.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} · {item.adminEmail ?? 'system'}
              </Text>
              {reason ? (
                <Text variant="caption" tone="secondary">
                  “{reason}”
                </Text>
              ) : null}
              {extra ? (
                <Text variant="caption" tone="faint" numberOfLines={2}>
                  {extra}
                </Text>
              ) : null}
            </PressableScale>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.sm, flexGrow: 1 },
  gap: { gap: spacing.sm },
  row: { padding: spacing.md, gap: 3, borderRadius: radii.md, backgroundColor: colors.surface },
});
