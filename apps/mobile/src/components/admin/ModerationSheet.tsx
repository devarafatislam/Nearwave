import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Input, Segmented, Sheet, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme/tokens';

/** How long a suspension lasts; 0 = until an admin reinstates the account. */
const DURATIONS: { value: number; label: string }[] = [
  { value: 1, label: '1d' },
  { value: 3, label: '3d' },
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
  { value: 0, label: 'Until lifted' },
];

export interface ModerationRequest {
  title: string;
  /** What will happen, in one sentence. */
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  /** Shows the duration picker (suspensions). */
  withDuration?: boolean;
  /** Called with the reason (always required, written to the audit trail) and the days, if any. */
  onConfirm: (reason: string, days: number | undefined) => void;
}

/**
 * Every admin action asks for a short reason: it is stored with the action in the audit trail
 * (and, for reports, as the resolution note).
 */
export function ModerationSheet({ request, onClose, busy }: { request: ModerationRequest | null; onClose: () => void; busy?: boolean }) {
  return (
    <Sheet visible={request !== null} onClose={onClose} title={request?.title}>
      {request ? <SheetBody key={request.title} request={request} busy={busy} /> : <View />}
    </Sheet>
  );
}

function SheetBody({ request, busy }: { request: ModerationRequest; busy?: boolean }) {
  const [reason, setReason] = useState('');
  const [days, setDays] = useState<number>(7);
  const valid = reason.trim().length >= 3;

  return (
    <View style={styles.body}>
      <Text variant="callout" tone="secondary">
        {request.description}
      </Text>
      {request.withDuration ? (
        <View style={styles.block}>
          <Text variant="overline" tone="muted">
            Duration
          </Text>
          <Segmented accessibilityLabel="Suspension length" options={DURATIONS} value={days} onChange={setDays} />
          <Text variant="caption" tone="faint">
            {days ? `The account is restored automatically after ${days} ${days === 1 ? 'day' : 'days'}.` : 'Stays suspended until an admin reinstates it.'}
          </Text>
        </View>
      ) : null}
      <Input
        label="Reason (kept in the audit trail)"
        value={reason}
        onChangeText={setReason}
        placeholder="What happened, and why this action"
        multiline
        maxLength={500}
        counter
      />
      <View style={styles.note}>
        <Text variant="caption" tone="faint">
          Remember: content involving minors or shared without consent must also be reported to the authorities (NCMEC CyberTipline), not only removed.
        </Text>
      </View>
      <Button
        title={request.confirmLabel}
        variant={request.destructive ? 'danger' : 'primary'}
        disabled={!valid}
        loading={busy}
        onPress={() => request.onConfirm(reason.trim(), request.withDuration && days ? days : undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.md },
  block: { gap: spacing.sm },
  note: { padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.surface },
});
