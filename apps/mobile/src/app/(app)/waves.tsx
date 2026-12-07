import { useEffect } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Hand } from 'lucide-react-native';
import { Button, EmptyState, Header, Screen, Skeleton, toast } from '@/components/ui';
import { PersonRow } from '@/components/people/PersonRow';
import { keys, useWave, useWaves } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { SignalEntry } from '@/api/types';
import { shortTime } from '@/lib/format';
import { colors, radii, spacing } from '@/theme/tokens';

export default function Waves() {
  const qc = useQueryClient();
  const waves = useWaves();

  // Loading the list marks the waves seen on the server: clear the badge.
  useEffect(() => {
    if (waves.isSuccess) void qc.invalidateQueries({ queryKey: keys.badges });
  }, [waves.isSuccess, qc]);

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Waves" subtitle="People who said hello without words" />
      </View>
      <FlatList
        data={waves.data ?? []}
        keyExtractor={(w) => w.user.id}
        refreshControl={<RefreshControl refreshing={waves.isRefetching} onRefresh={() => void waves.refetch()} tintColor={colors.textMuted} colors={[colors.accent]} />}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          waves.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} height={72} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState icon={<Hand size={34} color={colors.text} />} title="No waves yet" message="A wave is a light way to say hi. When someone waves at you, they’ll appear here." />
          )
        }
        renderItem={({ item }) => <WaveRow entry={item} />}
      />
    </Screen>
  );
}

function WaveRow({ entry }: { entry: SignalEntry }) {
  const wave = useWave(entry.user.id);
  const done = wave.isSuccess;
  return (
    <PersonRow
      user={entry.user}
      subtitle={entry.user.distance ? `${entry.user.distance.label} away` : 'Waved at you'}
      meta={shortTime(entry.at)}
      highlight={entry.isNew}
      onPress={() => router.push(`/user/${entry.user.id}`)}
      trailing={
        <Button
          title={done ? 'Waved' : 'Wave back'}
          size="sm"
          variant={done ? 'secondary' : 'primary'}
          fullWidth={false}
          disabled={done}
          loading={wave.isPending}
          onPress={() => wave.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) })}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: spacing.lg },
  list: { paddingBottom: spacing.huge, flexGrow: 1 },
  skeletons: { gap: spacing.sm, paddingHorizontal: spacing.lg },
});
