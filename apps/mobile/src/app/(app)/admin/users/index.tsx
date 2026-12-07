import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Search, Users } from 'lucide-react-native';
import { Avatar, EmptyState, Header, Input, PressableScale, Screen, Segmented, Skeleton, Text } from '@/components/ui';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminUsers, type AccountStatus, type AdminUserRow } from '@/api/admin';
import { errorMessage } from '@/api/client';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

type Filter = AccountStatus | 'ALL';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'BANNED', label: 'Banned' },
];

/** Every member, newest first; search by email, display name or account id. */
export default function AdminUsers() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);
  const users = useAdminUsers(debounced, filter === 'ALL' ? null : filter);
  const items = useMemo(() => users.data?.pages.flatMap((p) => p.items) ?? [], [users.data]);

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Members" />
        <Input
          value={query}
          onChangeText={setQuery}
          placeholder="Email, name or account id"
          icon={<Search size={18} color={colors.textMuted} />}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        <Segmented accessibilityLabel="Account status" options={FILTERS} value={filter} onChange={setFilter} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(u) => u.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => <UserRow user={item} />}
        onEndReachedThreshold={0.5}
        onEndReached={() => users.hasNextPage && !users.isFetchingNextPage && void users.fetchNextPage()}
        ListFooterComponent={users.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={{ margin: spacing.xl }} /> : undefined}
        refreshControl={<RefreshControl refreshing={users.isRefetching && !users.isFetchingNextPage} onRefresh={() => void users.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        ListEmptyComponent={
          users.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={68} radius={radii.md} />
              ))}
            </View>
          ) : users.isError ? (
            <EmptyState icon={<Users size={34} color={colors.text} />} title="Couldn’t load members" message={errorMessage(users.error)} actionLabel="Try again" onAction={() => void users.refetch()} />
          ) : (
            <EmptyState icon={<Users size={34} color={colors.text} />} title="No members found" message="Try another email, name or id." />
          )
        }
      />
    </Screen>
  );
}

function UserRow({ user }: { user: AdminUserRow }) {
  const name = user.displayName ?? 'No profile yet';
  return (
    <PressableScale onPress={() => router.push(`/admin/users/${user.id}`)} style={styles.row} accessibilityLabel={`${name}, ${user.email}`} scaleTo={0.985}>
      <Avatar uri={user.photoUrl} name={name} size={48} />
      <View style={styles.rowText}>
        <View style={styles.nameLine}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          {user.role === 'ADMIN' ? (
            <Text variant="caption" tone="accent">
              ADMIN
            </Text>
          ) : null}
        </View>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {user.email} · active {shortTime(user.lastActiveAt)}
        </Text>
        <View style={styles.nameLine}>
          <StatusPill status={user.status} suspendedUntil={user.suspendedUntil} />
          {user.reportsAgainst ? (
            <Text variant="caption" tone="danger">
              {user.reportsAgainst} {user.reportsAgainst === 1 ? 'report' : 'reports'}
            </Text>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.sm },
  list: { paddingBottom: spacing.huge, flexGrow: 1 },
  skeletons: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: 4 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
});
