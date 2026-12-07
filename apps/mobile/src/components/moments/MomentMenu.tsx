import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Trash2, UserRound } from 'lucide-react-native';
import { ListGroup, ListRow, Sheet, confirm, toast } from '@/components/ui';
import { SafetySheet, SHEET_CLOSE_MS } from '@/components/safety/SafetySheet';
import { useDeleteMoment } from '@/api/community';
import { errorMessage } from '@/api/client';
import type { Moment } from '@/api/types';
import { colors, spacing } from '@/theme/tokens';

interface MomentMenuProps {
  /** The moment whose ⋯ was tapped, or null when closed. */
  moment: Moment | null;
  onClose: () => void;
  /** After deleting your own moment (leave its page). */
  onDeleted?: () => void;
}

/** Options for a moment: delete your own; view, report or block for anyone else's. */
export function MomentMenu({ moment, onClose, onDeleted }: MomentMenuProps) {
  const remove = useDeleteMoment();
  // Keep showing the last moment while the sheet slides away.
  const [last, setLast] = useState(moment);
  if (moment !== null && moment !== last) setLast(moment);
  const shown = moment ?? last;
  if (!shown) return null;

  if (shown.mine) {
    const doDelete = async () => {
      onClose();
      await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
      const ok = await confirm({ title: 'Delete this moment?', message: 'It’s removed for everyone, with its likes and comments.', confirmLabel: 'Delete', destructive: true });
      if (!ok) return;
      remove.mutate(shown.id, {
        onSuccess: () => {
          toast.success('Moment deleted');
          onDeleted?.();
        },
        onError: (e) => toast.error(errorMessage(e)),
      });
    };
    return (
      <Sheet visible={moment !== null} onClose={onClose} title="Your moment">
        <View style={styles.body}>
          <ListGroup>
            <ListRow title="Delete moment" destructive icon={<Trash2 size={18} color={colors.danger} />} onPress={() => void doDelete()} />
          </ListGroup>
        </View>
      </Sheet>
    );
  }

  return (
    <SafetySheet
      visible={moment !== null}
      onClose={onClose}
      user={shown.author}
      report={{ title: 'Report this moment', params: { momentId: shown.id } }}
      onBlocked={onDeleted}
    >
      <ListRow
        title="View profile"
        icon={<UserRound size={18} color={colors.text} />}
        onPress={() => {
          onClose();
          setTimeout(() => router.push(`/user/${shown.author.id}`), SHEET_CLOSE_MS);
        }}
      />
    </SafetySheet>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: spacing.sm },
});
