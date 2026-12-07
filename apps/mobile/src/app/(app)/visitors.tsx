import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { EyeOff, Footprints } from 'lucide-react-native';
import { EmptyState, Header, Screen, Skeleton } from '@/components/ui';
import { PersonRow } from '@/components/people/PersonRow';
import { useVisitors } from '@/api/hooks';
import { ApiError, errorMessage } from '@/api/client';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

export default function Visitors() {
  const visitors = useVisitors();
  // Visits are reciprocal: you only see who viewed you if you let others see your visits too.
  const hidden = visitors.error instanceof ApiError && visitors.error.code === 'visits_hidden';

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Visitors" subtitle="Who viewed your profile lately" />
      </View>
      <FlatList
        data={visitors.data ?? []}
        keyExtractor={(v) => v.user.id}
        refreshControl={<RefreshControl refreshing={visitors.isRefetching} onRefresh={() => void visitors.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          visitors.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={72} radius={radii.md} />
              ))}
            </View>
          ) : hidden ? (
            <EmptyState
              icon={<EyeOff size={34} color={colors.text} />}
              title="Visitors are off"
              message="It works both ways: turn on “Share profile visits” to see who viewed you, and let others see your visits too."
              actionLabel="Open privacy settings"
              onAction={() => router.push('/settings/privacy')}
            />
          ) : visitors.isError ? (
            <EmptyState icon={<Footprints size={34} color={colors.text} />} title="Couldn’t load visitors" message={errorMessage(visitors.error)} actionLabel="Try again" onAction={() => void visitors.refetch()} />
          ) : (
            <EmptyState icon={<Footprints size={34} color={colors.text} />} title="No visitors yet" message="When someone views your profile, they’ll show up here for 30 days." />
          )
        }
        renderItem={({ item }) => (
          <PersonRow
            user={item.user}
            subtitle={item.user.distance ? `${item.user.distance.label} away` : undefined}
            meta={shortTime(item.at)}
            onPress={() => router.push(`/user/${item.user.id}`)}
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingBottom: spacing.huge, flexGrow: 1 },
  skeletons: { gap: spacing.sm, paddingHorizontal: spacing.lg },
});
