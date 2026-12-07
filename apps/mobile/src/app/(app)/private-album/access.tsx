import { useEffect } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react-native';
import { Button, EmptyState, Header, Screen, Skeleton, Text, confirm, toast } from '@/components/ui';
import { PersonRow } from '@/components/people/PersonRow';
import { keys } from '@/api/hooks';
import { useAlbumViewers, useGrantAlbum, useRevokeAlbum } from '@/api/privateAlbum';
import { errorMessage } from '@/api/client';
import type { AlbumViewer } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

/** Requests to see your private photos, and everyone who can see them now. */
export default function AlbumAccess() {
  const qc = useQueryClient();
  const viewers = useAlbumViewers();
  const requests = viewers.data?.requests ?? [];
  const granted = viewers.data?.granted ?? [];

  // The badge counts open requests: refresh it whenever the list changes.
  useEffect(() => {
    if (viewers.isSuccess) void qc.invalidateQueries({ queryKey: keys.badges });
  }, [viewers.isSuccess, viewers.dataUpdatedAt, qc]);

  const sections = [
    ...(requests.length ? [{ key: 'requests' as const, title: `Requests · ${requests.length}`, data: requests }] : []),
    ...(granted.length ? [{ key: 'granted' as const, title: `Can see your private photos · ${granted.length}`, data: granted }] : []),
  ];

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Requests & access" subtitle="Your private photos" />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.user.id}
        stickySectionHeadersEnabled={false}
        refreshControl={<RefreshControl refreshing={viewers.isRefetching} onRefresh={() => void viewers.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        contentContainerStyle={styles.list}
        renderSectionHeader={({ section }) => (
          <Text variant="overline" tone="muted" style={styles.sectionTitle}>
            {section.title}
          </Text>
        )}
        renderItem={({ item, section }) => (section.key === 'requests' ? <RequestRow entry={item} /> : <GrantedRow entry={item} />)}
        ListEmptyComponent={
          viewers.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} height={72} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<Lock size={34} color={colors.text} />}
              title="No requests yet"
              message="When someone asks to see your private photos, they’ll appear here. You decide who gets in."
              actionLabel="Manage private photos"
              onAction={() => router.push('/private-album')}
            />
          )
        }
      />
    </Screen>
  );
}

function RequestRow({ entry }: { entry: AlbumViewer }) {
  const grant = useGrantAlbum();
  const decline = useRevokeAlbum();
  const busy = grant.isPending || decline.isPending;
  return (
    <PersonRow
      user={entry.user}
      subtitle="Wants to see your private photos"
      meta={shortTime(entry.requestedAt)}
      highlight
      onPress={() => router.push(`/user/${entry.user.id}`)}
      trailing={
        <View style={styles.actions}>
          <Button
            title="Decline"
            size="sm"
            variant="secondary"
            fullWidth={false}
            disabled={busy}
            loading={decline.isPending}
            onPress={() => decline.mutate(entry.user.id, { onError: (e) => toast.error(errorMessage(e)) })}
          />
          <Button
            title="Approve"
            size="sm"
            fullWidth={false}
            disabled={busy}
            loading={grant.isPending}
            onPress={() =>
              grant.mutate(entry.user.id, {
                onSuccess: () => toast.success(`${entry.user.displayName} can now see your private photos`),
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
          />
        </View>
      }
    />
  );
}

function GrantedRow({ entry }: { entry: AlbumViewer }) {
  const revoke = useRevokeAlbum();
  const takeBack = async () => {
    const ok = await confirm({
      title: `Stop sharing with ${entry.user.displayName}?`,
      message: 'They won’t be able to open your private photos any more. They aren’t told.',
      confirmLabel: 'Stop sharing',
      destructive: true,
    });
    if (ok) revoke.mutate(entry.user.id, { onError: (e) => toast.error(errorMessage(e)) });
  };
  return (
    <PersonRow
      user={entry.user}
      subtitle={entry.grantedAt ? `Since ${shortTime(entry.grantedAt)}` : 'Can see your private photos'}
      onPress={() => router.push(`/user/${entry.user.id}`)}
      trailing={<Button title="Revoke" size="sm" variant="secondary" fullWidth={false} loading={revoke.isPending} onPress={() => void takeBack()} />}
    />
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingBottom: spacing.huge, flexGrow: 1 },
  sectionTitle: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.xs },
  skeletons: { gap: spacing.sm, paddingHorizontal: spacing.lg },
});
