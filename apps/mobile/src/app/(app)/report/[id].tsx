import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { Check, X } from 'lucide-react-native';
import { Button, IconButton, Input, ListGroup, ListRow, Screen, Text, Toggle, toast } from '@/components/ui';
import { useReport } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { ReportReason } from '@/api/types';
import { colors, radii, spacing } from '@/theme/tokens';

const REASONS: { value: ReportReason; label: string; hint: string }[] = [
  { value: 'HARASSMENT', label: 'Harassment or hate', hint: 'Threats, insults, unwanted sexual messages' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate photos or messages', hint: 'Nudity or graphic content they sent or posted' },
  { value: 'FAKE_PROFILE', label: 'Fake profile', hint: 'Someone else’s photos, impersonation, a bot' },
  { value: 'SCAM', label: 'Scam or asking for money', hint: 'Payments, crypto, links to other sites' },
  { value: 'UNDERAGE', label: 'May be under 18', hint: 'Nearwave is for adults only' },
  { value: 'SPAM', label: 'Spam or advertising', hint: 'Promotions, repeated copy-paste messages' },
  { value: 'OTHER', label: 'Something else', hint: 'Tell us below' },
];

export default function Report() {
  const params = useLocalSearchParams<{ id: string; name?: string; messageId?: string; momentId?: string }>();
  const name = params.name || 'this person';
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const report = useReport();

  const submit = () => {
    if (!reason) return;
    report.mutate(
      { userId: params.id, reason, details: details.trim(), alsoBlock, messageId: params.messageId, momentId: params.momentId },
      {
        onSuccess: () => {
          toast.success('Thanks for telling us. Our team will review it.');
          // Blocked: their profile and chat are gone, so leave them entirely.
          if (alsoBlock && router.canDismiss()) router.dismissAll();
          else goBack('/nearby');
        },
        onError: (e) => toast.error(errorMessage(e)),
      },
    );
  };

  const needsDetails = reason === 'OTHER' && details.trim().length < 5;

  return (
    <Screen
      scroll
      keyboard
      footer={<Button title="Send report" onPress={submit} loading={report.isPending} disabled={!reason || needsDetails} />}
    >
      <View style={styles.top}>
        <Text variant="title" style={{ flex: 1 }} accessibilityRole="header">
          Report {name}
        </Text>
        <IconButton icon={<X size={20} color={colors.text} />} label="Close" onPress={() => goBack('/nearby')} />
      </View>
      <Text variant="callout" tone="muted" style={styles.lede}>
        {params.messageId ? 'We’ll include the message you selected. ' : params.momentId ? 'We’ll include the moment you selected. ' : ''}
        Reports are confidential: {name} won’t know who reported them.
      </Text>

      <View style={styles.reasons} accessibilityRole="radiogroup" accessibilityLabel="Reason">
        {REASONS.map((r) => {
          const selected = reason === r.value;
          return (
            <Pressable
              key={r.value}
              onPress={() => setReason(r.value)}
              style={[styles.reason, selected && styles.reasonSelected]}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={`${r.label}. ${r.hint}`}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="bodyStrong">{r.label}</Text>
                <Text variant="caption" tone="muted">
                  {r.hint}
                </Text>
              </View>
              <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <Check size={14} color={colors.textOnAccent} strokeWidth={3} /> : null}</View>
            </Pressable>
          );
        })}
      </View>

      <Input
        label={reason === 'OTHER' ? 'What happened?' : 'Anything else we should know? (optional)'}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={1000}
        counter
        placeholder="Add details that help us understand"
      />

      <ListGroup footer={reason === 'UNDERAGE' ? 'Accounts reported as under 18 are paused right away while we review.' : undefined}>
        <ListRow title={`Also block ${name}`} subtitle="They won’t be able to see or contact you" trailing={<Toggle value={alsoBlock} onChange={setAlsoBlock} label={`Also block ${name}`} />} />
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg },
  lede: { marginTop: spacing.sm, marginBottom: spacing.xl },
  reasons: { gap: spacing.sm, marginBottom: spacing.xl },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reasonSelected: { borderColor: colors.accentBorder, backgroundColor: colors.accentSoft },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
