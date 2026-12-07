import { useCallback, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Skeleton } from '@/components/ui';
import { ProfileCard, type GridDensity } from './ProfileCard';
import type { UserCard } from '@/api/types';
import { colors, radii, spacing } from '@/theme/tokens';

/** Dense tiles run nearly edge to edge with hairline gaps; cards get the usual screen margins. */
const LAYOUT: Record<GridDensity, { columns: number; gap: number; side: number }> = {
  dense: { columns: 3, gap: 3, side: 3 },
  cards: { columns: 2, gap: spacing.sm, side: spacing.lg },
};

export function gridColumns(density: GridDensity) {
  return LAYOUT[density].columns;
}

interface PeopleGridProps {
  people: UserCard[];
  density: GridDensity;
  loading: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  onEndReached: () => void;
  header?: ReactElement | null;
  empty?: ReactElement | null;
  bottomInset: number;
}

/** Photo grid of people: paginated, pull to refresh, skeletons on first load. */
export function PeopleGrid({
  people,
  density,
  loading,
  refreshing,
  onRefresh,
  hasMore,
  loadingMore,
  onEndReached,
  header,
  empty,
  bottomInset,
}: PeopleGridProps) {
  const { width } = useWindowDimensions();
  const { columns, gap, side } = LAYOUT[density];
  const cellWidth = Math.floor((width - side * 2 - gap * (columns - 1)) / columns);
  // Headers and empty states keep normal screen margins even when the tiles run edge to edge.
  const inset = { paddingHorizontal: spacing.lg - side };
  const open = useCallback((user: UserCard) => router.push(`/user/${user.id}`), []);

  const renderItem = useCallback(
    ({ item, index }: { item: UserCard; index: number }) => (
      <ProfileCard user={item} width={cellWidth} density={density} index={index} onPress={open} />
    ),
    [cellWidth, density, open],
  );

  return (
    <FlatList
      // Changing the number of columns requires a fresh list.
      key={`grid-${columns}`}
      data={loading ? [] : people}
      numColumns={columns}
      keyExtractor={(item) => item.id}
      renderItem={renderItem}
      columnWrapperStyle={{ gap, marginBottom: gap }}
      contentContainerStyle={[styles.content, { paddingHorizontal: side, paddingBottom: bottomInset + spacing.xl }]}
      ListHeaderComponent={header ? <View style={inset}>{header}</View> : undefined}
      ListEmptyComponent={
        loading ? <SkeletonGrid columns={columns} cellWidth={cellWidth} density={density} gap={gap} /> : empty ? <View style={[styles.fill, inset]}>{empty}</View> : undefined
      }
      ListFooterComponent={
        loadingMore ? (
          <View style={styles.footer}>
            <ActivityIndicator color={colors.textMuted} />
          </View>
        ) : undefined
      }
      onEndReachedThreshold={0.6}
      onEndReached={() => hasMore && !loadingMore && onEndReached()}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.textMuted} colors={[colors.accent]} progressBackgroundColor={colors.surfaceRaised} />
      }
      showsVerticalScrollIndicator={false}
      initialNumToRender={12}
      windowSize={9}
      removeClippedSubviews
    />
  );
}

function SkeletonGrid({ columns, cellWidth, density, gap }: { columns: number; cellWidth: number; density: GridDensity; gap: number }) {
  const height = density === 'dense' ? cellWidth : cellWidth * (4 / 3);
  return (
    <View style={[styles.skeletons, { gap }]}>
      {Array.from({ length: columns * 5 }, (_, i) => (
        <Skeleton key={i} width={cellWidth} height={height} radius={density === 'dense' ? 6 : radii.lg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  fill: { flexGrow: 1 },
  footer: { paddingVertical: spacing.xl },
  skeletons: { flexDirection: 'row', flexWrap: 'wrap' },
});
