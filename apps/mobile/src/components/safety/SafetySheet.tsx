import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Ban, Flag } from 'lucide-react-native';
import { ListGroup, ListRow, Sheet, Text, confirm, toast } from '@/components/ui';
import { useBlock } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { colors, spacing } from '@/theme/tokens';

export const SHEET_CLOSE_MS = 320;

interface SafetySheetProps {
  visible: boolean;
  onClose: () => void;
  user: { id: string; displayName: string };
  /** Extra rows above the safety actions (e.g. "View profile"). */
  children?: ReactNode;
  /** Called after a successful block (leave the screen: the profile/chat is gone). */
  onBlocked?: () => void;
  /** Report something specific (a moment) instead of the person in general. */
  report?: { title: string; params: { momentId?: string; messageId?: string } };
}

/** Block and report, one tap away from every profile and conversation. */
export function SafetySheet({ visible, onClose, user, children, onBlocked, report }: SafetySheetProps) {
  const block = useBlock();

  const doBlock = async () => {
    onClose();
    // Let the sheet finish closing: iOS can't present a second modal mid-dismissal.
    await new Promise((resolve) => setTimeout(resolve, SHEET_CLOSE_MS));
    const ok = await confirm({
      title: `Block ${user.displayName}?`,
      message: 'They won’t be able to see you or message you, and your conversation will be hidden. They aren’t told.',
      confirmLabel: 'Block',
      destructive: true,
    });
    if (!ok) return;
    block.mutate(user.id, {
      onSuccess: () => {
        toast.success(`${user.displayName} is blocked`);
        onBlocked?.();
      },
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={user.displayName}>
      <View style={styles.body}>
        {children ? <ListGroup>{children}</ListGroup> : null}
        <ListGroup>
          <ListRow
            title={report?.title ?? `Report ${user.displayName}`}
            subtitle="Tell us what happened. They won’t know it was you."
            icon={<Flag size={18} color={colors.warning} />}
            onPress={() => {
              onClose();
              router.push({ pathname: '/report/[id]', params: { id: user.id, name: user.displayName, ...report?.params } });
            }}
          />
          <ListRow title={`Block ${user.displayName}`} destructive icon={<Ban size={18} color={colors.danger} />} onPress={() => void doBlock()} />
        </ListGroup>
        <Text variant="caption" tone="faint" center>
          If you feel unsafe, contact local emergency services.
        </Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg, paddingBottom: spacing.sm },
});
