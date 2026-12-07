import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Users } from 'lucide-react-native';
import { EmptyState, Header, Screen, Skeleton } from '@/components/ui';
import { PersonRow } from '@/components/people/PersonRow';
import { useFollowers, useFollowing } from '@/api/community';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

/** People you follow, or people who follow you. */
export default function People() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const followers = kind === 'followers';
  const following = useFollowing();
  const fans = useFollowers();
  const query = followers ? fans : following;
  const items = query.data ?? [];

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title={followers ? 'Followers' : 'Following'} subtitle={query.data ? `${items.length} ${items.length === 1 ? 'person' : 'people'}` : undefined} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(entry) => entry.user.id}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          query.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} height={64} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<Users size={34} color={colors.text} />}
              title={followers ? 'No followers yet' : 'You’re not following anyone'}
              message={
                followers
                  ? 'Post a moment or complete your profile: people who like what they see can follow you.'
                  : 'Follow people from their profile to see their moments and find them quickly in Nearby.'
              }
              actionLabel={followers ? 'Post a moment' : 'Browse Nearby'}
              onAction={() => router.push(followers ? '/moments/new' : '/nearby')}
            />
          )
        }
        renderItem={({ item }) => (
          <PersonRow
            user={item.user}
            subtitle={item.user.distance ? `${item.user.distance.label} away` : item.user.bio || null}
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
