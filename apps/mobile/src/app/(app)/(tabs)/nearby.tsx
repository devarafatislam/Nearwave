import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, CloudOff, EyeOff, LayoutGrid, MapPin, MapPinOff, Radar, Rows2, SlidersHorizontal, UserPlus } from 'lucide-react-native';
import { Avatar, Banner, Chip, EmptyState, IconButton, PressableScale, Screen, Segmented, Sheet, Text, TopTabs, Wordmark } from '@/components/ui';
import { PeopleGrid } from '@/components/people/PeopleGrid';
import { useTabBarInset } from '@/components/nav/TabBar';
import { useBadges, useMe, useNearby, usePrivacy, useUpdatePrivacy } from '@/api/hooks';
import { ApiError, errorMessage } from '@/api/client';
import type { UserCard } from '@/api/types';
import { openSystemSettings, useEnableLocation, useLocationAvailability } from '@/features/location';
import { NEARBY_TABS, RADIUS_OPTIONS, activeFilterCount, filtersForTab, useFilters } from '@/stores/filters';
import { colors, spacing } from '@/theme/tokens';

export default function Nearby() {
  const me = useMe();
  const privacy = usePrivacy();
  const badges = useBadges();
  const { filters, tab, setTab, set, reset, density, setDensity, hydrate } = useFilters();
  const updatePrivacy = useUpdatePrivacy();
  const permission = useLocationAvailability();
  const location = useEnableLocation();
  const bottomInset = useTabBarInset();
  const [radiusOpen, setRadiusOpen] = useState(false);

  // Start from the radius and ages this account saved last time.
  useEffect(() => {
    if (privacy.data) hydrate(privacy.data);
  }, [privacy.data, hydrate]);

  const sharing = Boolean(me.data?.locationSharing);
  const effective = useMemo(() => filtersForTab(filters, tab), [filters, tab]);
  const nearby = useNearby(effective, { enabled: sharing });
  const people = useMemo(() => nearby.data?.pages.flatMap((p) => p.items) ?? [], [nearby.data]);
  // "Online now" strip: only on the main tab, from the same area and filters.
  const onlineNow = useNearby(filtersForTab(filters, 'online'), { enabled: sharing && tab === 'nearby' });
  const online = useMemo(() => (onlineNow.data?.pages[0]?.items ?? []).slice(0, 15), [onlineNow.data]);
  const needsLocation = !sharing || (nearby.error instanceof ApiError && nearby.error.code === 'location_required');
  const filterCount = activeFilterCount(filters);

  const setRadius = (radiusKm: number) => {
    set({ radiusKm });
    updatePrivacy.mutate({ radiusKm });
  };
  const nextRadius = RADIUS_OPTIONS.find((r) => r > filters.radiusKm);

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        <View style={styles.flex}>
          <Wordmark size={26} />
        </View>
        <IconButton
          variant="plain"
          icon={density === 'dense' ? <Rows2 size={21} color={colors.text} /> : <LayoutGrid size={21} color={colors.text} />}
          label={density === 'dense' ? 'Show large cards' : 'Show compact grid'}
          onPress={() => setDensity(density === 'dense' ? 'cards' : 'dense')}
        />
        <IconButton
          variant="plain"
          icon={<SlidersHorizontal size={21} color={colors.text} />}
          label={filterCount ? `Filters, ${filterCount} active` : 'Filters'}
          badge={filterCount}
          onPress={() => router.push('/filters')}
        />
        <IconButton
          variant="plain"
          icon={<Bell size={21} color={colors.text} />}
          label="Notifications"
          badge={badges.data?.notifications}
          onPress={() => router.push('/notifications')}
        />
      </View>

      <TopTabs accessibilityLabel="Who to show" tabs={NEARBY_TABS} value={tab} onChange={setTab} />

      {sharing ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
          <Chip
            size="sm"
            label={`Within ${filters.radiusKm} km`}
            icon={<MapPin size={13} color={colors.text} />}
            selected
            onPress={() => setRadiusOpen(true)}
          />
          <Chip size="sm" label="Active today" selected={filters.recent} onPress={() => set({ recent: !filters.recent })} />
          {filterCount ? <Chip size="sm" label={`Clear ${filterCount} filter${filterCount > 1 ? 's' : ''}`} onPress={reset} /> : null}
        </ScrollView>
      ) : null}

      {sharing && tab === 'nearby' && online.length > 0 ? <OnlineStrip people={online} /> : null}

      {sharing && privacy.data && !privacy.data.discoverable ? (
        <Banner
          icon={<EyeOff size={18} color={colors.textSecondary} />}
          message="You’re hidden. You can see people, but you don’t appear in their Nearby."
          actionLabel="Change"
          onAction={() => router.push('/settings/privacy')}
        />
      ) : null}
      {sharing && (permission === 'denied' || permission === 'blocked' || permission === 'services_off') ? (
        <Banner
          tone="warning"
          icon={<MapPinOff size={18} color={colors.warning} />}
          message="Location is off on this phone, so distances are from where you last were."
          actionLabel={permission === 'denied' ? 'Turn on' : 'Settings'}
          onAction={permission === 'denied' ? () => void location.enable() : openSystemSettings}
        />
      ) : null}
    </View>
  );

  let empty: React.ReactElement | null = null;
  if (needsLocation) {
    const blocked = location.state === 'blocked' || location.state === 'services_off' || permission === 'blocked';
    empty = (
      <EmptyState
        icon={<Radar size={34} color={colors.text} />}
        title="See who’s around"
        message={
          blocked
            ? 'Location access is off for Nearwave. Allow “While using the app” in Settings to see people near you.'
            : 'Nearby needs your location while the app is open. Others only ever see a rounded distance, never where you are.'
        }
        actionLabel={blocked ? 'Open settings' : 'Turn on location'}
        onAction={blocked ? openSystemSettings : () => void location.enable()}
      />
    );
  } else if (nearby.isError) {
    empty = (
      <EmptyState
        icon={<CloudOff size={34} color={colors.text} />}
        title="Couldn’t load Nearby"
        message={errorMessage(nearby.error)}
        actionLabel="Try again"
        onAction={() => void nearby.refetch()}
      />
    );
  } else if (tab === 'following') {
    empty = (
      <EmptyState
        icon={<UserPlus size={34} color={colors.text} />}
        title="Nobody you follow is nearby"
        message={`Follow people from their profile and they’ll show up here when they’re within ${filters.radiusKm} km.`}
        actionLabel={nextRadius ? `Look within ${nextRadius} km` : undefined}
        onAction={nextRadius ? () => setRadius(nextRadius) : undefined}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={<Radar size={34} color={colors.text} />}
        title={tab === 'online' ? 'Nobody online right now' : 'Quiet around here'}
        message={
          filterCount
            ? 'Nobody matches these filters right now. Loosen them, or check back a little later.'
            : `Nobody within ${filters.radiusKm} km ${tab === 'online' ? 'has the app open' : 'is sharing their location'} right now.`
        }
        actionLabel={nextRadius ? `Look within ${nextRadius} km` : undefined}
        onAction={nextRadius ? () => setRadius(nextRadius) : undefined}
        secondaryLabel={filterCount ? 'Clear filters' : undefined}
        onSecondary={filterCount ? reset : undefined}
      />
    );
  }

  return (
    <Screen edges={['top']} padded={false}>
      <PeopleGrid
        people={needsLocation ? [] : people}
        density={density}
        loading={!needsLocation && nearby.isPending && sharing}
        refreshing={nearby.isRefetching && !nearby.isFetchingNextPage}
        onRefresh={() => {
          void nearby.refetch();
          if (tab === 'nearby') void onlineNow.refetch();
        }}
        hasMore={Boolean(nearby.hasNextPage)}
        loadingMore={nearby.isFetchingNextPage}
        onEndReached={() => void nearby.fetchNextPage()}
        header={header}
        empty={empty}
        bottomInset={bottomInset}
      />

      <Sheet visible={radiusOpen} onClose={() => setRadiusOpen(false)} title="How far to look">
        <View style={styles.sheetBody}>
          <Segmented
            accessibilityLabel="Search radius"
            options={RADIUS_OPTIONS.map((r) => ({ value: r, label: `${r} km` }))}
            value={filters.radiusKm}
            onChange={(r) => {
              setRadius(r);
              setRadiusOpen(false);
            }}
          />
          <Text variant="callout" tone="muted" center>
            Distances are always rounded. Nobody sees exactly where you are.
          </Text>
        </View>
      </Sheet>
    </Screen>
  );
}

/** Who has the app open right now, as a row of ringed avatars (tap to open a profile). */
function OnlineStrip({ people }: { people: UserCard[] }) {
  return (
    <View style={styles.strip}>
      <View style={styles.stripHead}>
        <View style={styles.liveDot} />
        <Text variant="overline" tone="secondary">
          Online now
        </Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.stripRow}>
        {people.map((person) => (
          <PressableScale
            key={person.id}
            onPress={() => router.push(`/user/${person.id}`)}
            style={styles.stripItem}
            accessibilityLabel={`${person.displayName}${person.distance ? `, ${person.distance.label} away` : ''}, online`}
          >
            <Avatar uri={person.photoUrl} name={person.displayName} tint={person.photoTint} size={62} ring online />
            <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.stripName}>
              {person.displayName}
            </Text>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: spacing.sm, paddingBottom: spacing.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, paddingTop: spacing.sm },
  bleed: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  strip: { gap: spacing.sm, marginTop: spacing.xs },
  stripHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.online },
  stripRow: { gap: spacing.md, paddingHorizontal: spacing.lg },
  stripItem: { width: 66, alignItems: 'center', gap: spacing.xs },
  stripName: { maxWidth: 66 },
  sheetBody: { gap: spacing.lg, paddingBottom: spacing.md },
});
