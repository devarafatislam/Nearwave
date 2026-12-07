import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { MessagesSquare } from 'lucide-react-native';
import { EmptyState, Header, PressableScale, Screen, Skeleton, Text } from '@/components/ui';
import { StatusPill } from '@/components/admin/StatusPill';
import { useAdminConversations } from '@/api/admin';
import { errorMessage } from '@/api/client';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

/** Everyone a member has chatted with. Opening this list is audited. */
export default function AdminConversations() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversations = useAdminConversations(id);

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Chats" subtitle="Member’s conversations" />
      </View>
      <FlatList
        data={conversations.data ?? []}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={conversations.isRefetching} onRefresh={() => void conversations.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        ListEmptyComponent={
          conversations.isPending ? (
            <View style={styles.gap}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={64} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<MessagesSquare size={34} color={colors.text} />}
              title={conversations.isError ? 'Couldn’t load chats' : 'No chats'}
              message={conversations.isError ? errorMessage(conversations.error) : 'This member hasn’t chatted with anyone.'}
            />
          )
        }
        renderItem={({ item }) => (
          <PressableScale onPress={() => router.push(`/admin/conversations/${item.id}`)} style={styles.row} accessibilityLabel={`Chat with ${item.partner?.displayName ?? 'a deleted member'}`} scaleTo={0.985}>
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {item.partner?.displayName ?? item.partner?.email ?? 'Deleted member'}
              </Text>
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {item.partner?.email ?? '—'} · {item.messages} messages · last {shortTime(item.lastMessageAt)}
              </Text>
            </View>
            {item.partner ? <StatusPill status={item.partner.status} /> : null}
          </PressableScale>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.sm, flexGrow: 1 },
  gap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surface },
  flex: { flex: 1, gap: 3 },
});
