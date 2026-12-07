import { useEffect, useRef } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, Megaphone } from 'lucide-react-native';
import { Avatar, EmptyState, Header, PressableScale, Screen, Skeleton, Text } from '@/components/ui';
import { useNotifications } from '@/api/hooks';
import { useMarkNotificationsRead } from '@/api/chat';
import type { AppNotification } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

function describe(n: AppNotification): { text: string; open?: () => void } {
  const name = n.actor?.displayName ?? 'Someone';
  switch (n.type) {
    case 'ALBUM_ACCESS_REQUEST':
      return { text: `${name} wants to see your private photos`, open: () => router.push('/private-album/access') };
    case 'ALBUM_ACCESS_GRANTED':
      return { text: `${name} shared their private photos with you 🔓`, open: n.actor ? () => router.push(`/user/${n.actor!.id}`) : undefined };
    case 'NEW_MESSAGE':
      return { text: `${name} sent you a message`, open: n.data.conversationId ? () => router.push(`/chat/${n.data.conversationId}`) : undefined };
    case 'WAVE':
      return { text: `${name} waved at you 👋`, open: n.actor ? () => router.push(`/user/${n.actor!.id}`) : undefined };
    case 'NEW_FOLLOWER':
      return { text: `${name} started following you`, open: n.actor ? () => router.push(`/user/${n.actor!.id}`) : undefined };
    case 'MOMENT_LIKE':
      return { text: `${name} liked your moment ❤️`, open: n.data.momentId ? () => router.push(`/moments/${n.data.momentId}`) : undefined };
    case 'MOMENT_COMMENT':
      return { text: `${name} commented on your moment`, open: n.data.momentId ? () => router.push(`/moments/${n.data.momentId}`) : undefined };
    default:
      return { text: n.data.body ?? n.data.title ?? 'News from Nearwave' };
  }
}

export default function Notifications() {
  const notifications = useNotifications();
  const { mutate: markAllRead } = useMarkNotificationsRead();
  const marked = useRef(false);
  const items = notifications.data?.items ?? [];
  const hasUnread = items.some((n) => !n.read);

  // Opening the list counts as seeing everything in it (the unread dots stay for this visit).
  useEffect(() => {
    if (hasUnread && !marked.current) {
      marked.current = true;
      markAllRead();
    }
  }, [hasUnread, markAllRead]);

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Notifications" />
      </View>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        refreshControl={<RefreshControl refreshing={notifications.isRefetching} onRefresh={() => void notifications.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          notifications.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={64} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState icon={<Bell size={34} color={colors.text} />} title="All quiet" message="Waves, private photo requests, new followers and reactions to your moments will show up here." />
          )
        }
        renderItem={({ item }) => {
          const { text, open } = describe(item);
          return (
            <PressableScale onPress={open} disabled={!open} style={[styles.row, !item.read && styles.unread]} scaleTo={0.985} accessibilityLabel={`${text}, ${shortTime(item.createdAt)}`}>
              {item.actor ? (
                <Avatar uri={item.actor.photoUrl} name={item.actor.displayName} tint={item.actor.photoTint} size={48} />
              ) : (
                <View style={styles.system}>
                  <Megaphone size={20} color={colors.text} />
                </View>
              )}
              <Text variant="callout" style={styles.text}>
                {text}
              </Text>
              <Text variant="caption" tone="faint">
                {shortTime(item.createdAt)}
              </Text>
              {!item.read ? <View style={styles.dot} /> : null}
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
  skeletons: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surface },
  unread: { backgroundColor: colors.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.accentBorder },
  system: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
