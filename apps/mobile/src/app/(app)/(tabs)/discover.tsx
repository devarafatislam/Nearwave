import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Compass, CloudOff, Footprints, Hand, Radar, Search, SearchX } from 'lucide-react-native';
import { Chip, EmptyState, Input, PressableScale, Screen, Segmented, Text } from '@/components/ui';
import { PeopleGrid } from '@/components/people/PeopleGrid';
import { useTabBarInset } from '@/components/nav/TabBar';
import { useBadges, useInterests, useMe, useNearby } from '@/api/hooks';
import { ApiError, errorMessage } from '@/api/client';
import type { NearbyFilters, NearbySort } from '@/api/types';
import { DEFAULT_FILTERS } from '@/stores/filters';
import { colors, radii, spacing } from '@/theme/tokens';

const SORTS: { value: NearbySort; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'active', label: 'Active' },
  { value: 'distance', label: 'Nearest' },
];

export default function Discover() {
  const me = useMe();
  const badges = useBadges();
  const interests = useInterests();
  const bottomInset = useTabBarInset();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [interest, setInterest] = useState<string | null>(null);
  const [sort, setSort] = useState<NearbySort>('new');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  // Discover looks wider than Nearby: the whole 50 km area.
  const filters: NearbyFilters = useMemo(() => ({ ...DEFAULT_FILTERS, radiusKm: 50, sort, interest }), [sort, interest]);
  const sharing = Boolean(me.data?.locationSharing);
  const results = useNearby(filters, { q: debounced, enabled: sharing });
  const people = useMemo(() => results.data?.pages.flatMap((p) => p.items) ?? [], [results.data]);
  const interestLabel = interests.data?.find((i) => i.slug === interest)?.label;
  const needsLocation = !sharing || (results.error instanceof ApiError && results.error.code === 'location_required');

  const heading = debounced ? `Results for “${debounced}”` : interestLabel ? `Into ${interestLabel}` : sort === 'new' ? 'New faces' : sort === 'active' ? 'Most active' : 'Closest to you';

  const header = (
    <View style={styles.header}>
      <View style={styles.titleRow}>
        <Text variant="overline" tone="muted">
          Within 50 km
        </Text>
        <Text variant="display" accessibilityRole="header">
          Discover
        </Text>
      </View>

      <Input
        value={query}
        onChangeText={setQuery}
        placeholder="Search names, bios, interests"
        icon={<Search size={18} color={colors.textMuted} />}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={60}
        accessibilityLabel="Search people"
      />

      <View style={styles.signals}>
        <SignalCard icon={<Hand size={20} color={colors.text} />} title="Waves" subtitle={badges.data?.waves ? `${badges.data.waves} new` : 'Who waved at you'} highlight={Boolean(badges.data?.waves)} onPress={() => router.push('/waves')} />
        <SignalCard icon={<Footprints size={20} color={colors.text} />} title="Visitors" subtitle="Who viewed you" onPress={() => router.push('/visitors')} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipScroll}>
        {interests.data?.map((i) => (
          <Chip key={i.id} label={i.label} emoji={i.emoji} size="sm" selected={interest === i.slug} onPress={() => setInterest(interest === i.slug ? null : i.slug)} />
        ))}
      </ScrollView>

      <View style={styles.resultsHead}>
        <Text variant="heading" numberOfLines={1} style={{ flex: 1 }}>
          {heading}
        </Text>
      </View>
      <Segmented accessibilityLabel="Sort results" options={SORTS} value={sort} onChange={setSort} />
    </View>
  );

  let empty: React.ReactElement;
  if (needsLocation) {
    empty = (
      <EmptyState
        icon={<Radar size={34} color={colors.text} />}
        title="Location is off"
        message="Discover shows people within 50 km of you, so it needs location sharing on."
        actionLabel="Set up location"
        onAction={() => router.push('/settings/location')}
      />
    );
  } else if (results.isError) {
    empty = (
      <EmptyState icon={<CloudOff size={34} color={colors.text} />} title="Couldn’t load people" message={errorMessage(results.error)} actionLabel="Try again" onAction={() => void results.refetch()} />
    );
  } else if (debounced || interest) {
    empty = (
      <EmptyState
        icon={<SearchX size={34} color={colors.text} />}
        title="No matches"
        message="Nobody within 50 km matches that right now. Try another word or interest."
        actionLabel="Clear search"
        onAction={() => {
          setQuery('');
          setInterest(null);
        }}
      />
    );
  } else {
    empty = <EmptyState icon={<Compass size={34} color={colors.text} />} title="Nobody new yet" message="As more people join around you, they’ll show up here." />;
  }

  return (
    <Screen edges={['top']} padded={false}>
      <PeopleGrid
        people={needsLocation ? [] : people}
        density="dense"
        loading={sharing && !needsLocation && results.isPending}
        refreshing={results.isRefetching && !results.isFetchingNextPage}
        onRefresh={() => void results.refetch()}
        hasMore={Boolean(results.hasNextPage)}
        loadingMore={results.isFetchingNextPage}
        onEndReached={() => void results.fetchNextPage()}
        header={header}
        empty={empty}
        bottomInset={bottomInset}
      />
    </Screen>
  );
}

function SignalCard({ icon, title, subtitle, highlight, onPress }: { icon: React.ReactNode; title: string; subtitle: string; highlight?: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} style={[styles.signal, highlight && styles.signalHighlight]} accessibilityLabel={`${title}, ${subtitle}`}>
      <View style={styles.signalIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Text variant="subheading">{title}</Text>
        <Text variant="caption" tone={highlight ? 'accent' : 'muted'} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md, paddingBottom: spacing.lg },
  titleRow: { paddingTop: spacing.md },
  signals: { flexDirection: 'row', gap: spacing.md },
  signal: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  signalHighlight: { borderColor: colors.accentBorder, backgroundColor: colors.accentSoft },
  signalIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  chipScroll: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  resultsHead: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
});
