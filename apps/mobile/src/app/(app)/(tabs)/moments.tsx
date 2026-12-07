import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { CloudOff, MapPin, PenLine, Sparkles, UserPlus } from 'lucide-react-native';
import { EmptyState, PressableScale, Screen, Skeleton, Text, TopTabs } from '@/components/ui';
import { MomentCard } from '@/components/moments/MomentCard';
import { MomentMenu } from '@/components/moments/MomentMenu';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { useTabBarInset } from '@/components/nav/TabBar';
import { useMoments } from '@/api/community';
import { ApiError, errorMessage } from '@/api/client';
import type { FeedScope, Moment } from '@/api/types';
import { colors, gradients, radii, shadows, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

const SCOPES: { value: FeedScope; label: string }[] = [
  { value: 'nearby', label: 'Nearby' },
  { value: 'following', label: 'Following' },
];

export default function Moments() {
  const [scope, setScope] = useState<FeedScope>('nearby');
  const feed = useMoments(scope);
  const bottomInset = useTabBarInset();
  const [menuFor, setMenuFor] = useState<Moment | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const needsLocation = feed.error instanceof ApiError && feed.error.code === 'location_required';

  const renderItem = useCallback(
    ({ item }: { item: Moment }) => <MomentCard moment={item} onOpenPhoto={setViewer} onMenu={setMenuFor} />,
    [],
  );

  let empty: React.ReactElement;
  if (feed.isPending) {
    empty = (
      <View style={styles.skeletons}>
        {Array.from({ length: 3 }, (_, i) => (
          <View key={i} style={styles.skeleton}>
            <View style={styles.skeletonHead}>
              <Skeleton width={42} height={42} radius={21} />
              <Skeleton width={140} height={16} />
            </View>
            <Skeleton height={16} />
            <Skeleton height={220} radius={radii.md} />
          </View>
        ))}
      </View>
    );
  } else if (needsLocation) {
    empty = (
      <EmptyState
        icon={<MapPin size={34} color={colors.text} />}
        title="Moments from around you"
        message="The Nearby feed shows moments from people within 50 km, so it needs location sharing on. Following works without it."
        actionLabel="Set up location"
        onAction={() => router.push('/settings/location')}
        secondaryLabel="See Following"
        onSecondary={() => setScope('following')}
      />
    );
  } else if (feed.isError) {
    empty = <EmptyState icon={<CloudOff size={34} color={colors.text} />} title="Couldn’t load moments" message={errorMessage(feed.error)} actionLabel="Try again" onAction={() => void feed.refetch()} />;
  } else if (scope === 'following') {
    empty = (
      <EmptyState
        icon={<UserPlus size={34} color={colors.text} />}
        title="Nothing here yet"
        message="Moments from people you follow show up here. Follow someone from their profile."
        actionLabel="Browse Nearby"
        onAction={() => setScope('nearby')}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={<Sparkles size={34} color={colors.text} />}
        title="Be the first to share"
        message="Post a moment: what you’re up to, a photo, a plan for tonight. People nearby will see it."
        actionLabel="Post a moment"
        onAction={() => router.push('/moments/new')}
      />
    );
  }

  return (
    <Screen edges={['top']} padded={false}>
      <FlatList
        data={items}
        keyExtractor={(m) => m.id}
        renderItem={renderItem}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text variant="display" accessibilityRole="header">
              Moments
            </Text>
            <TopTabs accessibilityLabel="Which moments" tabs={SCOPES} value={scope} onChange={setScope} />
            <PressableScale onPress={() => router.push('/moments/new')} style={styles.prompt} accessibilityLabel="Post a moment" scaleTo={0.98}>
              <View style={styles.promptIcon}>
                <PenLine size={18} color={colors.text} />
              </View>
              <Text variant="callout" tone="muted" style={styles.flex}>
                What’s happening around you?
              </Text>
            </PressableScale>
          </View>
        }
        ListEmptyComponent={<View style={styles.emptyWrap}>{empty}</View>}
        ListFooterComponent={feed.isFetchingNextPage ? <ActivityIndicator color={colors.textMuted} style={styles.more} /> : undefined}
        onEndReachedThreshold={0.6}
        onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()}
        refreshControl={
          <RefreshControl refreshing={feed.isRefetching && !feed.isFetchingNextPage} onRefresh={() => void feed.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} progressBackgroundColor={colors.surfaceRaised} />
        }
        contentContainerStyle={{ paddingBottom: bottomInset + spacing.huge, flexGrow: 1 }}
        showsVerticalScrollIndicator={false}
      />

      <PressableScale onPress={() => router.push('/moments/new')} style={[styles.fab, { bottom: bottomInset + spacing.lg }]} accessibilityLabel="Post a moment" scaleTo={0.92}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.fabFill, behindContent]} />
        <PenLine size={24} color={colors.textOnAccent} />
      </PressableScale>

      <MomentMenu moment={menuFor} onClose={() => setMenuFor(null)} />
      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.sm },
  prompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.lg,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  promptIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { flexGrow: 1, paddingHorizontal: spacing.lg },
  skeletons: { gap: spacing.xl, paddingTop: spacing.lg },
  skeleton: { gap: spacing.md },
  skeletonHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  more: { marginVertical: spacing.xl },
  fab: { position: 'absolute', right: spacing.xl, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', ...shadows.glow },
  fabFill: { borderRadius: 29 },
});
