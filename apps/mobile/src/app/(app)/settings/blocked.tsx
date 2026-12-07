import { FlatList, StyleSheet, View } from 'react-native';
import { Ban } from 'lucide-react-native';
import { Button, EmptyState, Header, Screen, Skeleton, confirm, toast } from '@/components/ui';
import { PersonRow } from '@/components/people/PersonRow';
import { useBlocks, useUnblock } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { BlockedEntry } from '@/api/types';
import { colors, radii, spacing } from '@/theme/tokens';

export default function Blocked() {
  const blocks = useBlocks();
  const unblock = useUnblock();

  const doUnblock = async (entry: BlockedEntry) => {
    const ok = await confirm({
      title: `Unblock ${entry.user.displayName}?`,
      message: 'You’ll be able to see each other again. Your old conversation won’t come back.',
      confirmLabel: 'Unblock',
    });
    if (!ok) return;
    unblock.mutate(entry.user.id, {
      onSuccess: () => toast.success(`${entry.user.displayName} is unblocked`),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  return (
    <Screen padded={false}>
      <View style={styles.top}>
        <Header title="Blocked people" />
      </View>
      <FlatList
        data={blocks.data ?? []}
        keyExtractor={(b) => b.user.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          blocks.isPending ? (
            <View style={styles.skeletons}>
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} height={72} radius={radii.md} />
              ))}
            </View>
          ) : (
            <EmptyState icon={<Ban size={34} color={colors.text} />} title="Nobody blocked" message="People you block can’t see you or message you. You can block someone from their profile or a chat." />
          )
        }
        renderItem={({ item }) => (
          <PersonRow
            user={item.user}
            subtitle={`Blocked ${new Date(item.blockedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`}
            trailing={<Button title="Unblock" variant="secondary" size="sm" fullWidth={false} onPress={() => void doUnblock(item)} loading={unblock.isPending && unblock.variables === item.user.id} />}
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
