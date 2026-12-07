import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { MessagesSquare } from 'lucide-react-native';
import { EmptyState, Header, PressableScale, Screen, Skeleton, Text } from '@/components/ui';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { useAdminMessages } from '@/api/admin';
import { errorMessage } from '@/api/client';
import { colors, radii, spacing } from '@/theme/tokens';

/** A conversation as stored, newest at the bottom. Reading it is audited for both members. */
export default function AdminMessages() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const messages = useAdminMessages(id);
  const [photo, setPhoto] = useState<string | null>(null);
  const items = useMemo(() => messages.data?.pages.flatMap((p) => p.items) ?? [], [messages.data]);
  const members = messages.data?.pages[0]?.members ?? [];
  const nameOf = (userId: string) => {
    const m = members.find((member) => member.id === userId);
    return m ? (m.displayName ?? m.email) : 'Deleted member';
  };
  const first = members[0]?.id;

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Conversation" subtitle={members.map((m) => m.displayName ?? m.email).join(' & ') || undefined} />
      </View>
      <FlatList
        data={items}
        inverted={items.length > 0}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        onEndReachedThreshold={0.4}
        onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && void messages.fetchNextPage()}
        ListFooterComponent={messages.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={{ margin: spacing.lg }} /> : undefined}
        ListEmptyComponent={
          messages.isPending ? (
            <View style={styles.gap}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={48} width={i % 2 ? '60%' : '75%'} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<MessagesSquare size={34} color={colors.text} />}
              title={messages.isError ? 'Couldn’t load messages' : 'No messages'}
              message={messages.isError ? errorMessage(messages.error) : 'Nothing was sent in this chat.'}
            />
          )
        }
        renderItem={({ item }) => {
          const left = item.senderId === first;
          return (
            <View style={[styles.bubbleWrap, left ? styles.left : styles.right]}>
              <Text variant="caption" tone="faint">
                {nameOf(item.senderId)} · {new Date(item.createdAt).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })}
                {item.viewOnce ? ` · flash${item.openedAt ? ' (opened)' : ''}` : ''}
              </Text>
              <View style={[styles.bubble, left ? styles.bubbleLeft : styles.bubbleRight]}>
                {item.body ? (
                  <Text variant="callout" selectable>
                    {item.body}
                  </Text>
                ) : null}
                {item.image ? (
                  <PressableScale onPress={() => setPhoto(item.image!.url)} accessibilityLabel="Open photo">
                    <Image source={{ uri: item.image.url }} style={styles.photo} contentFit="cover" cachePolicy="memory" />
                  </PressableScale>
                ) : item.kind === 'IMAGE' ? (
                  <Text variant="caption" tone="faint">
                    Photo no longer stored
                  </Text>
                ) : null}
              </View>
            </View>
          );
        }}
      />
      <ImageViewer uri={photo} onClose={() => setPhoto(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, gap: spacing.md, flexGrow: 1 },
  gap: { gap: spacing.md },
  bubbleWrap: { gap: 3, maxWidth: '82%' },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  bubble: { padding: spacing.md, borderRadius: radii.md, gap: spacing.xs },
  bubbleLeft: { backgroundColor: colors.surface },
  bubbleRight: { backgroundColor: colors.surfaceHigh },
  photo: { width: 180, height: 220, borderRadius: radii.sm },
});
