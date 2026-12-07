import { useEffect, useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUp, ImagePlus } from 'lucide-react-native';
import { IconButton, PressableScale } from '@/components/ui';
import { sendTyping } from '@/api/realtime';
import { colors, fonts, gradients, radii, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

const TYPING_REFRESH_MS = 3_000;
const TYPING_IDLE_MS = 4_000;

interface ComposerProps {
  conversationId: string;
  onSend: (text: string) => void;
  onPickImage: () => void;
  bottomInset: number;
}

/** Message box: grows with the text, reports "typing" (throttled), photo button and gradient send. */
export function Composer({ conversationId, onSend, onPickImage, bottomInset }: ComposerProps) {
  const [text, setText] = useState('');
  const lastTyping = useRef(0);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopTyping = () => {
    if (idle.current) clearTimeout(idle.current);
    idle.current = null;
    if (lastTyping.current) sendTyping(conversationId, false);
    lastTyping.current = 0;
  };

  useEffect(() => () => stopTyping(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const onChange = (value: string) => {
    setText(value);
    if (!value.trim()) return stopTyping();
    const now = Date.now();
    if (now - lastTyping.current > TYPING_REFRESH_MS) {
      sendTyping(conversationId, true);
      lastTyping.current = now;
    }
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(stopTyping, TYPING_IDLE_MS);
  };

  const submit = () => {
    const body = text.trim();
    if (!body) return;
    onSend(body);
    setText('');
    stopTyping();
  };

  const canSend = text.trim().length > 0;
  return (
    <View style={[styles.wrap, { paddingBottom: bottomInset + spacing.sm }]}>
      <IconButton icon={<ImagePlus size={22} color={colors.textSecondary} />} label="Send a photo" variant="plain" onPress={onPickImage} />
      <View style={styles.field}>
        <TextInput
          value={text}
          onChangeText={onChange}
          placeholder="Message"
          placeholderTextColor={colors.textFaint}
          multiline
          maxLength={2000}
          style={styles.input}
          keyboardAppearance="dark"
          accessibilityLabel="Message"
          maxFontSizeMultiplier={1.6}
        />
      </View>
      <PressableScale onPress={submit} disabled={!canSend} accessibilityLabel="Send" style={styles.send} scaleTo={0.9}>
        {canSend ? <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.sendFill, behindContent]} /> : null}
        <ArrowUp size={20} color={canSend ? colors.textOnAccent : colors.textFaint} strokeWidth={2.6} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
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
    maxHeight: 140,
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
