import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUp, ChevronLeft, MessageCircleOff, Trash2 } from 'lucide-react-native';
import { Avatar, EmptyState, IconButton, PressableScale, Skeleton, Text, VerifiedBadge, confirm, toast } from '@/components/ui';
import { MomentCard } from '@/components/moments/MomentCard';
import { MomentMenu } from '@/components/moments/MomentMenu';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { useAddComment, useDeleteComment, useMoment, useMomentComments } from '@/api/community';
import { ApiError, errorMessage } from '@/api/client';
import type { Moment, MomentComment } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, fonts, gradients, radii, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

export default function MomentPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const moment = useMoment(id);
  const comments = useMomentComments(id);
  const addComment = useAddComment(id);
  const deleteComment = useDeleteComment(id);
  const [text, setText] = useState('');
  const [menuFor, setMenuFor] = useState<Moment | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const input = useRef<TextInputInstance>(null);
  const items = useMemo(() => comments.data?.pages.flatMap((p) => p.items) ?? [], [comments.data]);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/moments'));

  const send = () => {
    const body = text.trim();
    if (!body) return;
    addComment.mutate(body, {
      onSuccess: () => setText(''),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  const remove = async (comment: MomentComment) => {
    const ok = await confirm({ title: 'Delete this comment?', message: 'It’s removed for everyone.', confirmLabel: 'Delete', destructive: true });
    if (ok) deleteComment.mutate(comment.id, { onError: (e) => toast.error(errorMessage(e)) });
  };

  const header = (
    <View style={[styles.bar, { paddingTop: insets.top + spacing.xs }]}>
      <IconButton icon={<ChevronLeft size={22} color={colors.text} />} label="Go back" variant="plain" onPress={leave} />
      <Text variant="subheading" accessibilityRole="header">
        Moment
      </Text>
      <View style={styles.barSide} />
    </View>
  );

  if (moment.isError) {
    const gone = moment.error instanceof ApiError && moment.error.status === 404;
    return (
      <View style={styles.root}>
        {header}
        <EmptyState
          icon={<MessageCircleOff size={34} color={colors.text} />}
          title={gone ? 'Moment unavailable' : 'Couldn’t load this moment'}
          message={gone ? 'It may have been deleted, or it isn’t visible to you.' : errorMessage(moment.error)}
          actionLabel={gone ? 'Go back' : 'Try again'}
          onAction={gone ? leave : () => void moment.refetch()}
        />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {header}
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <FlatList
          data={items}
          keyExtractor={(c) => c.id}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            moment.data ? (
              <View>
                <MomentCard moment={moment.data} compact={false} onOpenPhoto={setViewer} onMenu={setMenuFor} onComment={() => input.current?.focus()} />
                <Text variant="overline" tone="muted" style={styles.commentsTitle}>
                  {moment.data.commentCount ? `${moment.data.commentCount} ${moment.data.commentCount === 1 ? 'comment' : 'comments'}` : 'Comments'}
                </Text>
              </View>
            ) : (
              <View style={styles.loading}>
                <Skeleton width={180} height={18} />
                <Skeleton height={60} />
                <Skeleton height={240} radius={radii.md} />
              </View>
            )
          }
          ListEmptyComponent={
            comments.isPending ? (
              <ActivityIndicator color={colors.textMuted} style={styles.pad} />
            ) : moment.data ? (
              <Text variant="callout" tone="faint" center style={styles.pad}>
                No comments yet. Say something nice.
              </Text>
            ) : undefined
          }
          renderItem={({ item }) => <CommentRow comment={item} onDelete={() => void remove(item)} />}
          onEndReachedThreshold={0.5}
          onEndReached={() => comments.hasNextPage && !comments.isFetchingNextPage && void comments.fetchNextPage()}
          ListFooterComponent={comments.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={styles.pad} /> : undefined}
          contentContainerStyle={styles.list}
        />

        <View style={[styles.composer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <View style={styles.field}>
            <TextInput
              ref={input}
              value={text}
              onChangeText={setText}
              placeholder="Add a comment"
              placeholderTextColor={colors.textFaint}
              multiline
              maxLength={500}
              style={styles.input}
              keyboardAppearance="dark"
              accessibilityLabel="Comment"
              maxFontSizeMultiplier={1.6}
            />
          </View>
          <PressableScale onPress={send} disabled={!text.trim() || addComment.isPending} style={styles.send} accessibilityLabel="Post comment" scaleTo={0.9}>
            {text.trim() ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.sendFill, behindContent]} /> : null}
            {addComment.isPending ? <ActivityIndicator color="#fff" /> : <ArrowUp size={20} color={text.trim() ? colors.textOnAccent : colors.textFaint} strokeWidth={2.6} />}
          </PressableScale>
        </View>
      </KeyboardAvoidingView>

      <MomentMenu moment={menuFor} onClose={() => setMenuFor(null)} onDeleted={leave} />
      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

function CommentRow({ comment, onDelete }: { comment: MomentComment; onDelete: () => void }) {
  const author = comment.author;
  return (
    <View style={styles.comment}>
      <Pressable onPress={() => router.push(`/user/${author.id}`)} accessibilityRole="button" accessibilityLabel={`${author.displayName}, view profile`}>
        <Avatar uri={author.photoUrl} name={author.displayName} tint={author.photoTint} size={34} />
      </Pressable>
      <View style={styles.commentBody}>
        <View style={styles.commentHead}>
          <Text variant="bodyStrong" numberOfLines={1} style={styles.shrink}>
            {comment.mine ? 'You' : author.displayName}
          </Text>
          {author.verified ? <VerifiedBadge size={13} /> : null}
          <Text variant="caption" tone="faint">
            {shortTime(comment.createdAt)}
          </Text>
        </View>
        <Text variant="callout" selectable>
          {comment.body}
        </Text>
      </View>
      {comment.canDelete ? (
        <IconButton variant="plain" size={32} icon={<Trash2 size={16} color={colors.textFaint} />} label="Delete comment" onPress={onDelete} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  barSide: { width: 44 },
  list: { paddingBottom: spacing.xl, flexGrow: 1 },
  loading: { padding: spacing.lg, gap: spacing.md },
  commentsTitle: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xs },
  pad: { padding: spacing.xl },
  comment: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2 },
  commentBody: { flex: 1, gap: 2 },
  commentHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  shrink: { flexShrink: 1 },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    backgroundColor: colors.background,
  },
  field: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    justifyContent: 'center',
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
    paddingHorizontal: spacing.lg,
  },
  input: { color: colors.text, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, paddingTop: 11, paddingBottom: 11 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
  sendFill: { borderRadius: 22 },
});
