import { memo } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ellipsis, Heart, MessageCircle } from 'lucide-react-native';
import { Avatar, IconButton, PressableScale, Text, VerifiedBadge } from '@/components/ui';
import { MomentPhotos } from './MomentPhotos';
import { useOnline } from '@/api/realtime';
import { useLikeMoment } from '@/api/community';
import type { Moment } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, spacing } from '@/theme/tokens';

interface MomentCardProps {
  moment: Moment;
  /** Feed mode: long text is clamped and tapping the text or comments opens the moment. */
  compact?: boolean;
  onOpenPhoto: (url: string) => void;
  onMenu: (moment: Moment) => void;
  /** Detail mode: what the comment button does (focus the comment box). */
  onComment?: () => void;
}

/** A moment: who posted it and how far away, the text, photos, and like/comment actions. */
export const MomentCard = memo(function MomentCard({ moment, compact = true, onOpenPhoto, onMenu, onComment }: MomentCardProps) {
  const { width } = useWindowDimensions();
  const online = useOnline(moment.author.id, moment.author.online);
  const like = useLikeMoment();
  const author = moment.author;
  const name = author.age !== null ? `${author.displayName}, ${author.age}` : author.displayName;
  const meta = [moment.mine ? 'You' : author.distance?.label, shortTime(moment.createdAt)].filter(Boolean).join(' · ');
  const open = () => router.push(`/moments/${moment.id}`);

  const toggleLike = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    like.mutate({ id: moment.id, like: !moment.likedByMe });
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Pressable
          onPress={() => router.push(`/user/${author.id}`)}
          style={styles.author}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${meta}. View profile`}
        >
          <Avatar uri={author.photoUrl} name={author.displayName} tint={author.photoTint} size={42} online={online} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <Text variant="subheading" numberOfLines={1} style={styles.shrink}>
                {name}
              </Text>
              {author.verified ? <VerifiedBadge size={14} /> : null}
            </View>
            <Text variant="caption" tone="muted" numberOfLines={1}>
              {meta}
            </Text>
          </View>
        </Pressable>
        <IconButton variant="plain" size={36} icon={<Ellipsis size={20} color={colors.textMuted} />} label="Moment options" onPress={() => onMenu(moment)} />
      </View>

      {moment.body ? (
        <Pressable onPress={compact ? open : undefined} disabled={!compact} accessibilityHint={compact ? 'Opens the moment and its comments' : undefined}>
          <Text variant="body" numberOfLines={compact ? 6 : undefined} style={styles.body} selectable={!compact}>
            {moment.body}
          </Text>
        </Pressable>
      ) : null}

      <MomentPhotos photos={moment.photos} width={width - spacing.lg * 2} onOpen={onOpenPhoto} />

      <View style={styles.actions}>
        <PressableScale
          onPress={toggleLike}
          style={styles.action}
          scaleTo={0.85}
          accessibilityRole="button"
          accessibilityState={{ selected: moment.likedByMe }}
          accessibilityLabel={`${moment.likedByMe ? 'Unlike' : 'Like'}. ${moment.likeCount} ${moment.likeCount === 1 ? 'like' : 'likes'}`}
        >
          <Heart size={21} color={moment.likedByMe ? colors.accent : colors.textSecondary} fill={moment.likedByMe ? colors.accent : 'transparent'} strokeWidth={2} />
          <Text variant="callout" tone={moment.likedByMe ? 'accent' : 'secondary'}>
            {moment.likeCount > 0 ? moment.likeCount : 'Like'}
          </Text>
        </PressableScale>
        <PressableScale
          onPress={compact ? open : onComment}
          style={styles.action}
          scaleTo={0.9}
          accessibilityRole="button"
          accessibilityLabel={`Comment. ${moment.commentCount} ${moment.commentCount === 1 ? 'comment' : 'comments'}`}
        >
          <MessageCircle size={20} color={colors.textSecondary} />
          <Text variant="callout" tone="secondary">
            {moment.commentCount > 0 ? moment.commentCount : 'Comment'}
          </Text>
        </PressableScale>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  shrink: { flexShrink: 1 },
  body: { fontSize: 16, lineHeight: 23 },
  actions: { flexDirection: 'row', gap: spacing.xl },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, minHeight: 32 },
});
