import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, EyeOff, Zap } from 'lucide-react-native';
import { Text } from '@/components/ui';
import type { Message } from '@/api/types';
import { clockTime } from '@/lib/format';
import { colors, gradients, radii, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

const MAX_IMAGE_W = 236;
const MAX_IMAGE_H = 320;

export interface BubbleProps {
  message: Message;
  mine: boolean;
  /** First/last of a run of messages from the same person (corner shapes, time stamp). */
  first: boolean;
  last: boolean;
  /** "Seen", "Sent", … shown under my most recent message only. */
  status?: string | null;
  onRetry: (message: Message) => void;
  onLongPress: (message: Message) => void;
  onOpenImage: (uri: string) => void;
  /** Their flash photo: open it (once). */
  onOpenFlash: (message: Message) => void;
}

/**
 * One chat message. Mine use the brand gradient; theirs sit on a raised surface. Photos from the
 * other person arrive blurred and are only shown when tapped: nobody sees an image they didn't choose to.
 */
export const MessageBubble = memo(function MessageBubble({ message, mine, first, last, status, onRetry, onLongPress, onOpenImage, onOpenFlash }: BubbleProps) {
  const [revealed, setRevealed] = useState(mine);
  const failed = message.pending === 'failed';
  const sending = message.pending === 'sending';
  const corner = {
    borderTopLeftRadius: !mine && !first ? radii.xs - 2 : radii.lg,
    borderBottomLeftRadius: !mine && !last ? radii.xs - 2 : radii.lg,
    borderTopRightRadius: mine && !first ? radii.xs - 2 : radii.lg,
    borderBottomRightRadius: mine && !last ? radii.xs - 2 : radii.lg,
  };

  let content: React.ReactNode;
  if (message.viewOnce) {
    // Flash photo: never shown inline. Theirs opens once in the viewer; mine just shows its state.
    const canOpen = !mine && !message.opened;
    const title = mine ? 'Flash photo' : message.opened ? 'Flash photo · opened' : 'Flash photo';
    const subtitle = mine ? (message.opened ? 'Opened' : 'They can open it once') : message.opened ? 'No longer available' : 'Tap to view · opens once';
    content = (
      <Pressable
        onPress={canOpen ? () => onOpenFlash(message) : undefined}
        onLongPress={() => onLongPress(message)}
        delayLongPress={350}
        accessibilityRole={canOpen ? 'button' : 'text'}
        accessibilityLabel={`${title}. ${subtitle}`}
        style={[styles.flash, corner, !canOpen && styles.flashDone]}
      >
        {canOpen ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, corner, behindContent]} /> : null}
        <View style={[styles.flashIcon, canOpen && styles.flashIconLive]}>
          <Zap size={18} color={canOpen ? colors.textOnAccent : colors.textMuted} fill={canOpen ? colors.textOnAccent : 'transparent'} />
        </View>
        <View>
          <Text variant="bodyStrong" tone={canOpen ? 'onAccent' : 'default'}>
            {title}
          </Text>
          <Text variant="caption" tone={canOpen ? 'onAccent' : 'muted'}>
            {subtitle}
          </Text>
        </View>
      </Pressable>
    );
  } else if (message.kind === 'IMAGE' && message.image) {
    const ratio = message.image.width / Math.max(1, message.image.height);
    const w = ratio >= MAX_IMAGE_W / MAX_IMAGE_H ? MAX_IMAGE_W : MAX_IMAGE_H * ratio;
    const h = w / ratio;
    const uri = message.image.url;
    content = (
      <Pressable
        onPress={() => (revealed ? onOpenImage(uri) : setRevealed(true))}
        onLongPress={() => onLongPress(message)}
        accessibilityRole="imagebutton"
        accessibilityLabel={revealed ? 'Photo. Tap to view full screen' : 'Hidden photo. Tap to show'}
        style={[styles.image, corner, { width: w, height: h }]}
      >
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={revealed ? 0 : 40} transition={150} />
        {!revealed ? (
          <View style={styles.hidden}>
            <EyeOff size={22} color={colors.text} />
            <Text variant="caption">Tap to view photo</Text>
          </View>
        ) : null}
      </Pressable>
    );
  } else {
    const text = (
      <Text variant="body" tone={mine ? 'onAccent' : 'default'} selectable>
        {message.body}
      </Text>
    );
    content = (
      <Pressable onLongPress={() => onLongPress(message)} delayLongPress={350} style={[styles.bubble, corner, !mine && styles.theirs]} accessibilityHint={mine ? undefined : 'Long press for options'}>
        {mine ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, corner, behindContent]} /> : null}
        {text}
      </Pressable>
    );
  }

  return (
    <View style={[styles.wrap, mine ? styles.mine : styles.their, { marginTop: first ? spacing.md : 2 }]}>
      <View style={[sending && styles.sending]}>{content}</View>
      {failed ? (
        <Pressable onPress={() => onRetry(message)} style={styles.failed} accessibilityRole="button" accessibilityLabel="Message not sent. Tap to retry">
          <AlertCircle size={13} color={colors.danger} />
          <Text variant="caption" tone="danger">
            Not sent · Tap to retry
          </Text>
        </Pressable>
      ) : last ? (
        <Text variant="caption" tone="faint" style={styles.time}>
          {sending ? 'Sending…' : [clockTime(message.createdAt), status].filter(Boolean).join(' · ')}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { maxWidth: '78%', paddingHorizontal: spacing.lg },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  their: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingHorizontal: spacing.lg - 2, paddingVertical: spacing.sm + 2, overflow: 'hidden' },
  theirs: { backgroundColor: colors.surfaceRaised, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  image: { overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  hidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, backgroundColor: 'rgba(7,7,11,0.35)' },
  sending: { opacity: 0.6 },
  time: { marginTop: spacing.xs, marginHorizontal: spacing.xs },
  failed: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.xs, paddingVertical: 2 },
  flash: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingLeft: spacing.sm + 2,
    paddingRight: spacing.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.accentBorder,
  },
  flashDone: { borderColor: colors.border },
  flashIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  flashIconLive: { backgroundColor: 'rgba(255,255,255,0.2)' },
});
