import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Ban, Expand, Lock, MessagesSquare, RotateCcw, Timer, Trash2, UserX } from 'lucide-react-native';
import { Avatar, Button, EmptyState, Header, ListGroup, ListRow, PressableScale, Screen, Sheet, Skeleton, Text, toast } from '@/components/ui';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { ModerationSheet, type ModerationRequest } from '@/components/admin/ModerationSheet';
import { StatusPill } from '@/components/admin/StatusPill';
import { AUDIT_LABELS, REASON_LABELS } from '@/components/admin/labels';
import { useAccountAction, useAdminUser, useRemoveMedia, type AdminUserDetail, type AdminUserReport, type MediaKind } from '@/api/admin';
import { useMe } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

interface MediaTarget {
  kind: MediaKind;
  id: string;
  url: string;
  label: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** A member's whole account, for moderation and legal requests. Opening it is audited. */
export default function AdminUser() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const user = useAdminUser(id);
  const action = useAccountAction();
  const removeMedia = useRemoveMedia();
  const [sheet, setSheet] = useState<ModerationRequest | null>(null);
  const [media, setMedia] = useState<MediaTarget | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  if (user.isPending) {
    return (
      <Screen>
        <Header title="Member" />
        <View style={styles.gap}>
          <Skeleton height={120} radius={radii.lg} />
          <Skeleton height={240} radius={radii.lg} />
        </View>
      </Screen>
    );
  }
  if (user.isError || !user.data) {
    return (
      <Screen contentStyle={styles.center}>
        <EmptyState icon={<UserX size={34} color={colors.text} />} title="Couldn’t load member" message={errorMessage(user.error)} actionLabel="Try again" onAction={() => void user.refetch()} />
      </Screen>
    );
  }

  const d = user.data;
  const a = d.account;
  const name = d.profile?.displayName ?? a.email;
  const isMe = me.data?.id === a.id;
  const done = (message: string) => ({
    onSuccess: () => {
      setSheet(null);
      toast.success(message);
    },
    onError: (e: unknown) => toast.error(errorMessage(e)),
  });

  const suspend = () =>
    setSheet({
      title: `Suspend ${name}`,
      description: 'They are signed out on every device and can’t use Nearwave until the suspension ends.',
      confirmLabel: 'Suspend',
      destructive: true,
      withDuration: true,
      onConfirm: (reason, days) => action.mutate({ userId: a.id, action: { kind: 'suspend', days }, reason }, done('Account suspended')),
    });
  const ban = () =>
    setSheet({
      title: `Ban ${name}`,
      description: 'Permanent. They are signed out everywhere and can never sign in again with this account.',
      confirmLabel: 'Ban permanently',
      destructive: true,
      onConfirm: (reason) => action.mutate({ userId: a.id, action: { kind: 'ban' }, reason }, done('Account banned')),
    });
  const reinstate = () =>
    setSheet({
      title: `Reinstate ${name}`,
      description: 'The account becomes active again right away.',
      confirmLabel: 'Reinstate',
      onConfirm: (reason) => action.mutate({ userId: a.id, action: { kind: 'reinstate' }, reason }, done('Account reinstated')),
    });
  const remove = (target: MediaTarget) => {
    setMedia(null);
    setTimeout(
      () =>
        setSheet({
          title: `Remove ${target.label.toLowerCase()}`,
          description: 'The file is deleted for good. The member is not told automatically.',
          confirmLabel: 'Remove',
          destructive: true,
          onConfirm: (reason) => removeMedia.mutate({ userId: a.id, kind: target.kind, mediaId: target.id, reason }, done('Removed')),
        }),
      300,
    );
  };

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title={name} subtitle="Member account" />
      </View>
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={user.isRefetching} onRefresh={() => void user.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
      >
        <View style={styles.card}>
          <View style={styles.identity}>
            <Avatar uri={d.profile?.photoUrl} name={name} tint={d.profile?.photoTint} size={72} />
            <View style={styles.flex}>
              <Text variant="subheading" numberOfLines={1}>
                {name}
                {a.age !== null ? `, ${a.age}` : ''}
              </Text>
              <Text variant="callout" tone="muted" selectable numberOfLines={1}>
                {a.email}
              </Text>
              <StatusPill status={a.status} suspendedUntil={a.suspendedUntil} />
            </View>
          </View>
          <Text variant="caption" tone="faint" selectable>
            {a.role === 'ADMIN' ? 'ADMIN · ' : ''}ID {a.id}
          </Text>
          {isMe ? (
            <Text variant="caption" tone="muted">
              This is your own account: actions are disabled.
            </Text>
          ) : (
            <View style={styles.actions}>
              {a.status === 'ACTIVE' ? (
                <Button title="Suspend" size="sm" fullWidth={false} icon={<Timer size={16} color={colors.textOnAccent} />} onPress={suspend} />
              ) : (
                <Button title="Reinstate" size="sm" fullWidth={false} icon={<RotateCcw size={16} color={colors.textOnAccent} />} onPress={reinstate} />
              )}
              {a.status === 'SUSPENDED' ? <Button title="Change suspension" variant="secondary" size="sm" fullWidth={false} onPress={suspend} /> : null}
              {a.status !== 'BANNED' ? <Button title="Ban" variant="danger" size="sm" fullWidth={false} icon={<Ban size={16} color={colors.text} />} onPress={ban} /> : null}
            </View>
          )}
        </View>

        <ListGroup>
          <ListRow
            title="Chats"
            subtitle={`${plural(d.counts.conversations ?? 0, 'conversation')} · ${plural(d.counts.messagesSent ?? 0, 'message')} sent`}
            icon={<MessagesSquare size={18} color={colors.textSecondary} />}
            onPress={() => router.push(`/admin/users/${a.id}/conversations`)}
          />
        </ListGroup>

        <Section title="Account">
          <ListGroup>
            <ListRow title="Joined" value={date(a.createdAt)} />
            <ListRow title="Last active" value={date(a.lastActiveAt)} />
            <ListRow title="Email verified" value={date(a.emailVerifiedAt)} />
            <ListRow title="Photo verified" value={a.verifiedAt ? date(a.verifiedAt) : 'No'} />
            <ListRow title="Date of birth" value={a.dateOfBirth ?? '—'} />
            <ListRow title="Age check" value={a.ageVerification ?? '—'} />
            <ListRow title="Terms accepted" value={a.termsAcceptedAt ? `${date(a.termsAcceptedAt)} (v${a.termsVersion ?? '?'})` : '—'} />
            <ListRow title="Signed-in sessions" value={String(a.activeSessions)} />
            <ListRow title="Devices" value={a.devices.length ? a.devices.map((dev) => `${dev.platform} (${shortTime(dev.lastSeenAt)})`).join(', ') : 'None'} />
            <ListRow title="Location sharing" value={d.location.sharing ? `On · updated ${d.location.updatedAt ? shortTime(d.location.updatedAt) : 'never'}` : 'Off'} />
          </ListGroup>
          <Text variant="caption" tone="faint">
            Exact coordinates are never stored for display and are not available here.
          </Text>
        </Section>

        {d.profile ? (
          <Section title="Profile">
            <View style={styles.card}>
              {d.profile.pronouns ? <Fact label="Pronouns" value={d.profile.pronouns} /> : null}
              <Fact label="Bio" value={d.profile.bio || '—'} />
              {d.profile.interests.length ? <Fact label="Interests" value={d.profile.interests.join(' · ')} /> : null}
              {Object.entries(d.profile.details)
                .filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && v.length === 0))
                .map(([k, v]) => (
                  <Fact key={k} label={k} value={Array.isArray(v) ? v.join(', ') : String(v)} />
                ))}
            </View>
          </Section>
        ) : null}

        <Section title={`Photos · ${(d.profile?.photoUrl ? 1 : 0) + d.photos.length}`}>
          <Thumbs
            items={[
              ...(d.profile?.photoUrl ? [{ kind: 'profile-photo' as const, id: 'main', url: d.profile.photoUrl, label: 'Main photo' }] : []),
              ...d.photos.map((p) => ({ kind: 'photo' as const, id: p.id, url: p.url, label: 'Profile photo' })),
            ]}
            onPress={setMedia}
          />
        </Section>

        <Section title={`Private photos · ${d.privatePhotos.length}`} icon={<Lock size={13} color={colors.textMuted} />}>
          <Thumbs items={d.privatePhotos.map((p) => ({ kind: 'private-photo' as const, id: p.id, url: p.url, label: 'Private photo' }))} onPress={setMedia} />
          <Text variant="caption" tone="faint">
            {d.counts.privateAlbumViewers ?? 0} {d.counts.privateAlbumViewers === 1 ? 'person has' : 'people have'} access.
          </Text>
        </Section>

        {d.moments.length ? (
          <Section title={`Moments · ${d.counts.moments ?? d.moments.length}`}>
            {d.moments.map((m) => (
              <View key={m.id} style={styles.card}>
                <Text variant="caption" tone="faint">
                  {date(m.createdAt)} · {m.likes} likes · {m.comments} comments
                </Text>
                {m.body ? <Text variant="callout">{m.body}</Text> : null}
                {m.photos.length ? <Thumbs items={m.photos.map((url, i) => ({ kind: 'moment' as const, id: m.id, url, label: `Moment photo ${i + 1}` }))} onPress={setMedia} small /> : null}
                <Button
                  title="Remove moment"
                  variant="ghost"
                  size="sm"
                  fullWidth={false}
                  icon={<Trash2 size={14} color={colors.danger} />}
                  onPress={() => remove({ kind: 'moment', id: m.id, url: '', label: 'Moment' })}
                />
              </View>
            ))}
          </Section>
        ) : null}

        <Section title={`Reports against · ${d.reportsAgainst.length}`}>
          <Reports items={d.reportsAgainst} side="reporter" />
        </Section>
        <Section title={`Reports made · ${d.reportsMade.length}`}>
          <Reports items={d.reportsMade} side="reported" />
        </Section>

        <Section title="Numbers">
          <View style={styles.card}>
            {Object.entries(d.counts).map(([k, v]) => (
              <Fact key={k} label={k} value={String(v)} />
            ))}
          </View>
        </Section>

        <Section title="Audit trail">
          {d.audit.length ? (
            <View style={styles.card}>
              {d.audit.map((entry) => (
                <Text key={entry.id} variant="caption" tone="secondary">
                  {shortTime(entry.createdAt)} · {AUDIT_LABELS[entry.action] ?? entry.action} · {entry.adminEmail ?? 'system'}
                  {typeof entry.details.reason === 'string' ? ` · “${entry.details.reason}”` : ''}
                </Text>
              ))}
              <Button title="Full audit trail" variant="ghost" size="sm" fullWidth={false} onPress={() => router.push({ pathname: '/admin/audit', params: { userId: a.id } })} />
            </View>
          ) : (
            <Text variant="caption" tone="faint">
              No admin activity yet.
            </Text>
          )}
        </Section>
      </ScrollView>

      <Sheet visible={media !== null} onClose={() => setMedia(null)} title={media?.label}>
        <View style={styles.sheet}>
          <ListGroup>
            <ListRow
              title="View full size"
              icon={<Expand size={18} color={colors.text} />}
              onPress={() => {
                const url = media?.url ?? null;
                setMedia(null);
                setTimeout(() => setViewing(url), 300);
              }}
            />
            <ListRow title={media?.kind === 'moment' ? 'Remove whole moment' : 'Remove photo'} destructive icon={<Trash2 size={18} color={colors.danger} />} onPress={() => media && remove(media)} />
          </ListGroup>
        </View>
      </Sheet>
      <ModerationSheet request={sheet} onClose={() => setSheet(null)} busy={action.isPending || removeMedia.isPending} />
      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

function Section({ title, icon, children }: { title: string; icon?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        {icon}
        <Text variant="overline" tone="muted">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="muted" style={styles.factLabel}>
        {label}
      </Text>
      <Text variant="callout" style={styles.flex} selectable>
        {value}
      </Text>
    </View>
  );
}

function Thumbs({ items, onPress, small }: { items: MediaTarget[]; onPress: (item: MediaTarget) => void; small?: boolean }) {
  if (!items.length) {
    return (
      <Text variant="caption" tone="faint">
        None
      </Text>
    );
  }
  const size = small ? 64 : 92;
  return (
    <View style={styles.thumbs}>
      {items.map((item) => (
        <PressableScale key={`${item.kind}-${item.id}-${item.url}`} onPress={() => onPress(item)} accessibilityLabel={item.label}>
          <Image source={{ uri: item.url }} style={{ width: size, height: size, borderRadius: radii.sm, backgroundColor: colors.surfaceHigh }} contentFit="cover" cachePolicy="memory" />
        </PressableScale>
      ))}
    </View>
  );
}

function Reports({ items, side }: { items: AdminUserDetail['reportsAgainst']; side: 'reporter' | 'reported' }) {
  if (!items.length) {
    return (
      <Text variant="caption" tone="faint">
        None
      </Text>
    );
  }
  return (
    <View style={styles.card}>
      {items.map((r: AdminUserReport) => {
        const other = r[side];
        return (
          <PressableScale key={r.id} onPress={() => router.push(`/admin/users/${other.id}`)} style={styles.report} accessibilityLabel="Open the other member" scaleTo={0.99}>
            <Text variant="caption" tone={r.reason === 'UNDERAGE' ? 'danger' : 'default'}>
              {REASON_LABELS[r.reason] ?? r.reason} · {r.status.toLowerCase()} · {shortTime(r.createdAt)}
            </Text>
            <Text variant="caption" tone="muted" numberOfLines={2}>
              {side === 'reporter' ? 'By' : 'Against'} {other.displayName ?? other.email}
              {r.details ? ` — “${r.details}”` : ''}
            </Text>
            {r.resolutionNote ? (
              <Text variant="caption" tone="faint">
                Resolution: {r.resolutionNote}
              </Text>
            ) : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.huge, gap: spacing.xl },
  center: { justifyContent: 'center' },
  gap: { gap: spacing.md },
  card: { padding: spacing.md, gap: spacing.sm, borderRadius: radii.lg, backgroundColor: colors.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  fact: { flexDirection: 'row', gap: spacing.md },
  factLabel: { width: 110, paddingTop: 2 },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  report: { gap: 2, paddingVertical: spacing.xs },
  sheet: { paddingBottom: spacing.sm },
});
