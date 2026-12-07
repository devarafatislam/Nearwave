import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Ellipsis, Flag, ImagePlus, LockOpen, MessageCircleOff, Trash2, UserRound, Zap } from 'lucide-react-native';
import { Avatar, EmptyState, IconButton, ListGroup, ListRow, Sheet, Skeleton, Text, VerifiedBadge, toast } from '@/components/ui';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { TypingDots } from '@/components/chat/TypingDots';
import { Composer } from '@/components/chat/Composer';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { FlashViewer } from '@/components/chat/FlashViewer';
import { SafetySheet, SHEET_CLOSE_MS } from '@/components/safety/SafetySheet';
import { useConversation, useMe, useMessages } from '@/api/hooks';
import { useMarkRead, useSendMessage } from '@/api/chat';
import { useOpenFlash } from '@/api/community';
import { useGrantAlbum } from '@/api/privateAlbum';
import { useIsTyping, useOnline } from '@/api/realtime';
import { ApiError, errorMessage } from '@/api/client';
import type { FlashPhoto, Message } from '@/api/types';
import { activityLabel, dayLabel } from '@/lib/format';
import { pickImage } from '@/lib/images';
import { colors, spacing } from '@/theme/tokens';

const RUN_GAP_MS = 5 * 60_000;

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

function sameRun(a: Message | undefined, b: Message | undefined) {
  return Boolean(a && b && a.senderId === b.senderId && Math.abs(new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) < RUN_GAP_MS && sameDay(a.createdAt, b.createdAt));
}

/** True while the software keyboard is up (to drop the home-indicator padding under the composer). */
function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  const me = useMe();
  const myId = me.data?.id;
  const convo = useConversation(id);
  const messages = useMessages(id);
  const { send, retry, discard } = useSendMessage(id, myId);
  const { mutate: markRead } = useMarkRead(id);
  const typing = useIsTyping(id);
  const partner = convo.data?.user;
  const shareAlbum = useGrantAlbum();
  const hasPrivatePhotos = (me.data?.stats.privatePhotos ?? 0) > 0;
  const online = useOnline(partner?.id, partner?.online ?? false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selected, setSelected] = useState<Message | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [flash, setFlash] = useState<{ photo: FlashPhoto | null } | null>(null);
  const { mutate: openFlashPhoto, isPending: flashLoading } = useOpenFlash(id);

  const items = useMemo(() => messages.data?.pages.flatMap((p) => p.items) ?? [], [messages.data]);

  // Read receipts: mark read whenever a new message from them arrives while this chat is open.
  const newestIncoming = items.find((m) => m.senderId !== myId && !m.pending)?.id;
  useFocusEffect(
    useCallback(() => {
      if (newestIncoming) markRead();
    }, [newestIncoming, markRead]),
  );

  const myLatest = items.find((m) => m.senderId === myId && !m.pending);
  const partnerRead = convo.data?.partnerLastReadAt;
  const statusFor = (m: Message) => {
    if (m !== myLatest) return null;
    return partnerRead && new Date(partnerRead) >= new Date(m.createdAt) ? 'Seen' : 'Sent';
  };

  const failToast = (error: unknown) => {
    // Network failures stay visible on the message itself ("Not sent · Tap to retry").
    if (error instanceof ApiError && error.status !== 0) toast.error(errorMessage(error));
  };

  const sendText = (body: string) => void send({ kind: 'TEXT', body }).catch(failToast);
  const sendPhoto = async (viewOnce: boolean) => {
    setPhotoMenu(false);
    // Let the sheet finish closing: iOS can't present the picker mid-dismissal.
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    const picked = await pickImage({ source: 'library', maxSize: 1600 }).catch(() => null);
    if (picked) void send({ kind: 'IMAGE', ...picked, viewOnce }).catch(failToast);
  };

  const onOpenFlash = useCallback(
    (m: Message) => {
      setFlash({ photo: null });
      openFlashPhoto(m.id, {
        onSuccess: (photo) => setFlash({ photo }),
        onError: (error) => {
          setFlash(null);
          toast.error(error instanceof ApiError && error.status === 410 ? 'This flash photo has already been opened.' : errorMessage(error));
        },
      });
    },
    [openFlashPhoto],
  );
  // Closing drops the photo from memory: it can't be shown again.
  const closeFlash = useCallback(() => setFlash(null), []);

  const onRetry = useCallback((m: Message) => void retry(m).catch(failToast), [retry]);
  const onLongPress = useCallback(
    (m: Message) => {
      if (m.senderId === myId && m.pending !== 'failed') return;
      setSelected(m);
    },
    [myId],
  );

  if (convo.isError) {
    const gone = convo.error instanceof ApiError && (convo.error.status === 404 || convo.error.status === 403);
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <EmptyState
          icon={<MessageCircleOff size={34} color={colors.text} />}
          title={gone ? 'Conversation unavailable' : 'Couldn’t open chat'}
          message={gone ? 'This conversation has ended or this person is no longer available.' : errorMessage(convo.error)}
          actionLabel={gone ? 'Back to messages' : 'Try again'}
          onAction={gone ? () => router.replace('/messages') : () => void convo.refetch()}
        />
      </View>
    );
  }

  const activity = partner ? activityLabel(online, partner.lastActiveAt) : null;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <IconButton icon={<ChevronLeft size={22} color={colors.text} />} label="Go back" variant="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace('/messages'))} />
        {partner ? (
          <Pressable style={styles.who} onPress={() => router.push(`/user/${partner.id}`)} accessibilityRole="button" accessibilityLabel={`${partner.displayName}, view profile`}>
            <Avatar uri={partner.photoUrl} name={partner.displayName} tint={partner.photoTint} size={40} online={online} />
            <View style={styles.whoText}>
              <View style={styles.nameRow}>
                <Text variant="subheading" numberOfLines={1} style={styles.shrink}>
                  {partner.displayName}
                </Text>
                {partner.verified ? <VerifiedBadge size={14} /> : null}
              </View>
              <Text variant="caption" tone={typing ? 'accent' : online ? 'online' : 'muted'} numberOfLines={1}>
                {typing ? 'typing…' : (activity ?? (partner.distance ? `${partner.distance.label} away` : ' '))}
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.who}>
            <Skeleton width={40} height={40} radius={20} />
            <Skeleton width={120} height={16} />
          </View>
        )}
        <IconButton icon={<Ellipsis size={22} color={colors.text} />} label="Conversation options" variant="plain" onPress={() => partner && setMenuOpen(true)} />
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {messages.isPending ? (
          <View style={[styles.flex, styles.center]}>
            <ActivityIndicator color={colors.textMuted} />
          </View>
        ) : (
          <FlatList
            inverted
            data={items}
            keyExtractor={(m) => m.clientId ?? m.id}
            contentContainerStyle={styles.list}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            onEndReachedThreshold={0.4}
            onEndReached={() => messages.hasNextPage && !messages.isFetchingNextPage && void messages.fetchNextPage()}
            ListHeaderComponent={typing ? <TypingDots /> : undefined}
            ListFooterComponent={
              messages.isFetchingNextPage ? (
                <ActivityIndicator color={colors.textMuted} style={styles.older} />
              ) : !messages.hasNextPage && partner ? (
                <View style={styles.intro}>
                  <Avatar uri={partner.photoUrl} name={partner.displayName} tint={partner.photoTint} size={72} ring />
                  <Text variant="heading" center>
                    Chat with {partner.displayName}
                  </Text>
                  <Text variant="callout" tone="muted" center>
                    Keep it kind. Photos you receive stay blurred until you tap them, flash photos open only once, and you can block or report from the ⋯ menu at any time.
                  </Text>
                </View>
              ) : undefined
            }
            renderItem={({ item, index }) => {
              const newer = items[index - 1];
              const older = items[index + 1];
              const showDay = !older || !sameDay(older.createdAt, item.createdAt);
              return (
                <View>
                  {showDay ? (
                    <Text variant="caption" tone="faint" center style={styles.day}>
                      {dayLabel(item.createdAt)}
                    </Text>
                  ) : null}
                  <MessageBubble
                    message={item}
                    mine={item.senderId === myId}
                    first={!sameRun(older, item)}
                    last={!sameRun(item, newer)}
                    status={statusFor(item)}
                    onRetry={onRetry}
                    onLongPress={onLongPress}
                    onOpenImage={setViewer}
                    onOpenFlash={onOpenFlash}
                  />
                </View>
              );
            }}
          />
        )}

        {convo.data && !convo.data.canSend ? (
          <View style={[styles.closed, { paddingBottom: insets.bottom + spacing.md }]}>
            <Text variant="callout" tone="muted" center>
              {convo.data.user.displayName} isn’t available right now, so you can’t send messages.
            </Text>
          </View>
        ) : (
          <Composer conversationId={id} onSend={sendText} onPickImage={() => setPhotoMenu(true)} bottomInset={keyboard ? 0 : insets.bottom} />
        )}
      </KeyboardAvoidingView>

      {partner ? (
        <SafetySheet visible={menuOpen} onClose={() => setMenuOpen(false)} user={partner} onBlocked={() => router.replace('/messages')}>
          <ListRow
            title="View profile"
            icon={<UserRound size={18} color={colors.text} />}
            onPress={() => {
              setMenuOpen(false);
              setTimeout(() => router.push(`/user/${partner.id}`), SHEET_CLOSE_MS);
            }}
          />
          {hasPrivatePhotos ? (
            <ListRow
              title="Share my private photos"
              subtitle="They can open your private album until you take access back"
              icon={<LockOpen size={18} color={colors.text} />}
              onPress={() => {
                setMenuOpen(false);
                shareAlbum.mutate(partner.id, {
                  onSuccess: () => toast.success(`${partner.displayName} can now see your private photos`),
                  onError: (e) => toast.error(errorMessage(e)),
                });
              }}
            />
          ) : null}
        </SafetySheet>
      ) : null}

      <Sheet visible={selected !== null} onClose={() => setSelected(null)} title="Message">
        <View style={styles.sheetBody}>
          <ListGroup>
            {selected && selected.senderId === myId ? (
              <ListRow
                title="Delete unsent message"
                destructive
                icon={<Trash2 size={18} color={colors.danger} />}
                onPress={() => {
                  if (selected) discard(selected);
                  setSelected(null);
                }}
              />
            ) : (
              <ListRow
                title="Report this message"
                subtitle="Our team will review it. They won’t know it was you."
                icon={<Flag size={18} color={colors.warning} />}
                onPress={() => {
                  const message = selected;
                  setSelected(null);
                  if (message && partner) {
                    setTimeout(() => router.push({ pathname: '/report/[id]', params: { id: partner.id, name: partner.displayName, messageId: message.id } }), SHEET_CLOSE_MS);
                  }
                }}
              />
            )}
          </ListGroup>
        </View>
      </Sheet>

      <Sheet visible={photoMenu} onClose={() => setPhotoMenu(false)} title="Send a photo">
        <View style={styles.sheetBody}>
          <ListGroup>
            <ListRow title="Photo" subtitle="Stays in the chat" icon={<ImagePlus size={18} color={colors.text} />} onPress={() => void sendPhoto(false)} />
            <ListRow
              title="Flash photo"
              subtitle="They can open it once, for 10 seconds. Then it’s deleted."
              icon={<Zap size={18} color={colors.accent} />}
              onPress={() => void sendPhoto(true)}
            />
          </ListGroup>
        </View>
      </Sheet>

      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
      <FlashViewer visible={flash !== null} photo={flash?.photo ?? null} loading={flashLoading} onClose={closeFlash} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  whoText: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  shrink: { flexShrink: 1 },
  list: { paddingVertical: spacing.md },
  day: { marginTop: spacing.xl, marginBottom: spacing.xs },
  older: { marginVertical: spacing.lg },
  intro: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.xxxl, paddingTop: spacing.xxxl, paddingBottom: spacing.lg },
  closed: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  sheetBody: { paddingBottom: spacing.sm },
});
