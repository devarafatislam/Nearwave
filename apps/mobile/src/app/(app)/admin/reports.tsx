import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Flag, MessageSquare, Sparkles } from 'lucide-react-native';
import { Avatar, Button, EmptyState, Header, PressableScale, Screen, Segmented, Skeleton, Text, toast } from '@/components/ui';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { ModerationSheet, type ModerationRequest } from '@/components/admin/ModerationSheet';
import { StatusPill } from '@/components/admin/StatusPill';
import { REASON_LABELS } from '@/components/admin/labels';
import { useAdminReports, useResolveReport, type AdminReport, type ReportStatus } from '@/api/admin';
import { errorMessage } from '@/api/client';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

const TABS: { value: ReportStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'ACTIONED', label: 'Actioned' },
  { value: 'DISMISSED', label: 'Dismissed' },
];

/** The report queue, oldest open report first, with the reported message or moment as evidence. */
export default function AdminReports() {
  const [status, setStatus] = useState<ReportStatus>('OPEN');
  const reports = useAdminReports(status);
  const resolve = useResolveReport();
  const [sheet, setSheet] = useState<ModerationRequest | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  const act = (report: AdminReport, action: 'DISMISS' | 'WARN' | 'SUSPEND' | 'BAN') => {
    const name = report.reported.displayName ?? report.reported.email;
    const copy = {
      DISMISS: { title: 'Dismiss report', description: 'No action against the account. The report is closed.', confirmLabel: 'Dismiss', destructive: false },
      WARN: { title: `Warn ${name}`, description: 'The report is closed as actioned; the account stays active.', confirmLabel: 'Close with warning', destructive: false },
      SUSPEND: { title: `Suspend ${name}`, description: 'They are signed out everywhere and can’t use Nearwave until the suspension ends.', confirmLabel: 'Suspend', destructive: true },
      BAN: { title: `Ban ${name}`, description: 'Permanent. They are signed out everywhere and can never sign in again.', confirmLabel: 'Ban permanently', destructive: true },
    }[action];
    setSheet({
      ...copy,
      withDuration: action === 'SUSPEND',
      onConfirm: (note, days) =>
        resolve.mutate(
          { reportId: report.id, action, note, days },
          {
            onSuccess: () => {
              setSheet(null);
              toast.success('Report resolved');
            },
            onError: (e) => toast.error(errorMessage(e)),
          },
        ),
    });
  };

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Reports" />
        <Segmented accessibilityLabel="Report status" options={TABS} value={status} onChange={setStatus} />
      </View>
      <FlatList
        data={reports.data ?? []}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={reports.isRefetching} onRefresh={() => void reports.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        ListEmptyComponent={
          reports.isPending ? (
            <View style={styles.gap}>
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} height={180} radius={radii.lg} />
              ))}
            </View>
          ) : (
            <EmptyState icon={<Flag size={34} color={colors.text} />} title={status === 'OPEN' ? 'Queue is empty' : 'Nothing here'} message="Reports from members appear here." />
          )
        }
        renderItem={({ item }) => <ReportCard report={item} onAct={(action) => act(item, action)} onPhoto={setPhoto} />}
      />
      <ModerationSheet request={sheet} onClose={() => setSheet(null)} busy={resolve.isPending} />
      <ImageViewer uri={photo} onClose={() => setPhoto(null)} />
    </Screen>
  );
}

function ReportCard({ report, onAct, onPhoto }: { report: AdminReport; onAct: (action: 'DISMISS' | 'WARN' | 'SUSPEND' | 'BAN') => void; onPhoto: (uri: string) => void }) {
  const r = report.reported;
  const open = report.status === 'OPEN';
  return (
    <View style={styles.card}>
      <PressableScale onPress={() => router.push(`/admin/users/${r.id}`)} style={styles.person} accessibilityLabel={`Open ${r.displayName ?? r.email}`} scaleTo={0.98}>
        <Avatar uri={r.photoUrl} name={r.displayName ?? '?'} size={48} />
        <View style={styles.flex}>
          <Text variant="subheading" numberOfLines={1}>
            {r.displayName ?? 'No profile'}
          </Text>
          <Text variant="caption" tone="muted" numberOfLines={1}>
            {r.email} · {r.reportsAgainst} {r.reportsAgainst === 1 ? 'report' : 'reports'}
          </Text>
          <StatusPill status={r.status} suspendedUntil={r.suspendedUntil} />
        </View>
      </PressableScale>

      <View style={styles.reasonRow}>
        <View style={[styles.reason, report.reason === 'UNDERAGE' && styles.reasonUrgent]}>
          <Text variant="caption" tone={report.reason === 'UNDERAGE' ? 'danger' : 'default'}>
            {REASON_LABELS[report.reason] ?? report.reason}
          </Text>
        </View>
        <Text variant="caption" tone="faint">
          {shortTime(report.createdAt)} · by {report.reporter.displayName ?? report.reporter.email}
        </Text>
      </View>
      {report.details ? (
        <Text variant="callout" tone="secondary">
          “{report.details}”
        </Text>
      ) : null}

      {report.message ? (
        <View style={styles.evidence}>
          <View style={styles.evidenceHead}>
            <MessageSquare size={14} color={colors.textMuted} />
            <Text variant="caption" tone="muted">
              Reported message{report.message.viewOnce ? ' (flash photo)' : ''} · {shortTime(report.message.createdAt)}
            </Text>
          </View>
          {report.message.body ? <Text variant="callout">{report.message.body}</Text> : null}
          {report.message.imageUrl ? (
            <PressableScale onPress={() => onPhoto(report.message!.imageUrl!)} accessibilityLabel="Open reported photo">
              <Image source={{ uri: report.message.imageUrl }} style={styles.evidencePhoto} contentFit="cover" cachePolicy="memory" />
            </PressableScale>
          ) : report.message.kind === 'IMAGE' ? (
            <Text variant="caption" tone="faint">
              The photo is no longer stored (flash photo already opened).
            </Text>
          ) : null}
        </View>
      ) : null}

      {report.moment ? (
        <View style={styles.evidence}>
          <View style={styles.evidenceHead}>
            <Sparkles size={14} color={colors.textMuted} />
            <Text variant="caption" tone="muted">
              Reported moment
            </Text>
          </View>
          {report.moment.body ? <Text variant="callout">{report.moment.body}</Text> : null}
          <View style={styles.thumbs}>
            {report.moment.photos.map((uri) => (
              <PressableScale key={uri} onPress={() => onPhoto(uri)} accessibilityLabel="Open moment photo">
                <Image source={{ uri }} style={styles.thumb} contentFit="cover" cachePolicy="memory" />
              </PressableScale>
            ))}
          </View>
        </View>
      ) : null}

      {report.resolutionNote ? (
        <Text variant="caption" tone="faint">
          Resolution: {report.resolutionNote}
        </Text>
      ) : null}

      {open ? (
        <View style={styles.actions}>
          <Button title="Dismiss" variant="secondary" size="sm" fullWidth={false} onPress={() => onAct('DISMISS')} />
          <Button title="Warn" variant="secondary" size="sm" fullWidth={false} onPress={() => onAct('WARN')} />
          <Button title="Suspend" size="sm" fullWidth={false} onPress={() => onAct('SUSPEND')} />
          <Button title="Ban" variant="danger" size="sm" fullWidth={false} onPress={() => onAct('BAN')} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.md },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.md, flexGrow: 1 },
  gap: { gap: spacing.md },
  card: { padding: spacing.lg, gap: spacing.md, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  person: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 3 },
  reasonRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  reason: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill, backgroundColor: colors.surfaceHigh },
  reasonUrgent: { backgroundColor: colors.dangerSoft },
  evidence: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.background },
  evidenceHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  evidencePhoto: { width: 160, height: 200, borderRadius: radii.md },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  thumb: { width: 72, height: 72, borderRadius: radii.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
