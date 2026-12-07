import { memo, useMemo } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, CloudOff, MessageCircle } from 'lucide-react-native';
import { Avatar, EmptyState, IconButton, PressableScale, Screen, Skeleton, Text, VerifiedBadge } from '@/components/ui';
import { useTabBarInset } from '@/components/nav/TabBar';
import { useBadges, useConversations, useMe } from '@/api/hooks';
import { useIsTyping, useOnline } from '@/api/realtime';
import { errorMessage } from '@/api/client';
import type { ConversationSummary } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

export default function Messages() {
  const me = useMe();
  const badges = useBadges();
  const conversations = useConversations();
  const bottomInset = useTabBarInset();
  const items = useMemo(() => conversations.data?.pages.flatMap((p) => p.items) ?? [], [conversations.data]);

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        <Text variant="display" style={{ flex: 1 }} accessibilityRole="header">
          Messages
        </Text>
        <IconButton icon={<Bell size={20} color={colors.text} />} label="Notifications" badge={badges.data?.notifications} onPress={() => router.push('/notifications')} />
      </View>

      {items.length ? (
        <Text variant="overline" tone="muted" style={styles.sectionTitle}>
          Chats
        </Text>
      ) : null}
    </View>
  );

  let empty: React.ReactElement;
  if (conversations.isPending) {
    empty = (
      <View style={styles.skeletons}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={styles.skeletonRow}>
            <Skeleton width={56} height={56} radius={28} />
            <View style={{ flex: 1, gap: spacing.sm }}>
              <Skeleton width="45%" height={16} />
              <Skeleton width="75%" height={14} />
            </View>
          </View>
        ))}
      </View>
    );
  } else if (conversations.isError) {
    empty = (
      <EmptyState
        icon={<CloudOff size={34} color={colors.text} />}
        title="Couldn’t load messages"
        message={errorMessage(conversations.error)}
        actionLabel="Try again"
        onAction={() => void conversations.refetch()}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={<MessageCircle size={34} color={colors.text} />}
        title="No chats yet"
        message="Say hi to someone nearby. Your conversations appear here."
        actionLabel="See who’s nearby"
        onAction={() => router.navigate('/nearby')}
      />
    );
  }

  return (
    <Screen edges={['top']} padded={false}>
      <FlatList
        data={items}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <ConversationRow conversation={item} myId={me.data?.id} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={conversations.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={{ margin: spacing.xl }} /> : undefined}
        onEndReachedThreshold={0.5}
        onEndReached={() => conversations.hasNextPage && !conversations.isFetchingNextPage && void conversations.fetchNextPage()}
        refreshControl={
          <RefreshControl
            refreshing={conversations.isRefetching && !conversations.isFetchingNextPage}
            onRefresh={() => void conversations.refetch()}
            tintColor={colors.textMuted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surfaceRaised}
          />
        }
        contentContainerStyle={{ paddingBottom: bottomInset + spacing.xl, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const ConversationRow = memo(function ConversationRow({ conversation, myId }: { conversation: ConversationSummary; myId: string | undefined }) {
  const user = conversation.user;
  const online = useOnline(user?.id, user?.online ?? false);
  const typing = useIsTyping(conversation.id);
  const unread = conversation.unreadCount > 0;
  const last = conversation.lastMessage;
  const name = user?.displayName ?? 'Nearwave member';

  let preview = 'Say hi 👋';
  if (last) {
    const mine = last.senderId === myId;
    const text = last.kind === 'IMAGE' ? '📷 Photo' : (last.body ?? '');
    preview = mine ? `You: ${text}` : text;
  }

  return (
    <PressableScale
      onPress={() => router.push(`/chat/${conversation.id}`)}
      scaleTo={0.985}
      style={styles.row}
      accessibilityLabel={`${name}${unread ? `, ${conversation.unreadCount} unread` : ''}. ${typing ? 'Typing' : preview}`}
    >
      <Avatar uri={user?.photoUrl} name={name} tint={user?.photoTint} size={56} online={online} />
      <View style={styles.rowText}>
        <View style={styles.rowTop}>
          <Text variant="subheading" numberOfLines={1} style={styles.shrink}>
            {name}
          </Text>
          {user?.verified ? <VerifiedBadge size={14} /> : null}
          <Text variant="caption" tone={unread ? 'accent' : 'faint'} style={styles.time}>
            {shortTime(conversation.lastMessageAt)}
          </Text>
        </View>
        <View style={styles.rowBottom}>
          <Text
            variant="callout"
            tone={typing ? 'accent' : unread ? 'default' : 'muted'}
            numberOfLines={1}
            style={[styles.preview, unread && !typing && styles.previewUnread]}
          >
            {typing ? 'typing…' : preview}
          </Text>
          {unread ? (
            <View style={styles.unread}>
              <Text variant="caption" tone="onAccent" style={styles.unreadText}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
});

const styles = StyleSheet.create({
  headerBlock: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: spacing.md, paddingBottom: spacing.xs },
  sectionTitle: { marginTop: spacing.md, marginLeft: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: 3 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  rowBottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  shrink: { flexShrink: 1 },
  time: { marginLeft: 'auto' },
  preview: { flex: 1 },
  previewUnread: { fontFamily: 'InterTight_500Medium' },
  unread: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radii.pill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  unreadText: { fontSize: 11, lineHeight: 13 },
  skeletons: { paddingHorizontal: spacing.lg, gap: spacing.lg, paddingTop: spacing.md },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
