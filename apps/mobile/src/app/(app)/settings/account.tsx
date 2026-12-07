import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { BadgeCheck, KeyRound, LogOut, Mail, Trash2 } from 'lucide-react-native';
import { Button, Header, Input, ListGroup, ListRow, Screen, Sheet, Text, confirm, toast } from '@/components/ui';
import { DeleteAccountSheet } from '@/components/account/DeleteAccountSheet';
import { useChangePassword, useMe } from '@/api/hooks';
import { useSignOutEverywhere } from '@/api/chat';
import { errorMessage } from '@/api/client';
import { useAuth } from '@/stores/auth';
import { colors, spacing } from '@/theme/tokens';

function passwordProblem(password: string) {
  if (password.length < 8) return 'Use at least 8 characters';
  if (!/[A-Za-z]/.test(password)) return 'Include at least one letter';
  if (!/[0-9]/.test(password)) return 'Include at least one number';
  return null;
}

export default function Account() {
  const qc = useQueryClient();
  const me = useMe();
  const everywhere = useSignOutEverywhere();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const account = me.data;

  const endLocalSession = async () => {
    await useAuth.getState().clear();
    qc.clear();
  };

  const signOutEverywhere = async () => {
    const ok = await confirm({
      title: 'Sign out everywhere?',
      message: 'Every phone signed in to this account, including this one, will be signed out.',
      confirmLabel: 'Sign out everywhere',
      destructive: true,
    });
    if (!ok) return;
    everywhere.mutate(undefined, {
      onSuccess: () => void endLocalSession(),
      onError: (e) => toast.error(errorMessage(e)),
    });
  };

  return (
    <Screen scroll>
      <Header title="Account & security" />
      <View style={styles.groups}>
        <ListGroup title="Sign-in">
          <ListRow title="Email" subtitle={account?.email} icon={<Mail size={18} color={colors.textSecondary} />} />
          <ListRow title="Change password" icon={<KeyRound size={18} color={colors.textSecondary} />} onPress={() => setPasswordOpen(true)} />
        </ListGroup>

        <ListGroup title="Verification" footer="Verified members show a blue badge. Verifying your identity in the app isn’t available yet.">
          <ListRow
            title={account?.verified ? 'Verified member' : 'Not verified yet'}
            subtitle={account?.emailVerified ? 'Email address confirmed' : undefined}
            icon={<BadgeCheck size={18} color={account?.verified ? colors.verified : colors.textSecondary} />}
          />
        </ListGroup>

        <ListGroup title="Sessions">
          <ListRow title="Sign out everywhere" subtitle="Use this if you lost a phone or shared your password" icon={<LogOut size={18} color={colors.textSecondary} />} onPress={() => void signOutEverywhere()} />
        </ListGroup>

        <ListGroup title="Danger zone">
          <ListRow title="Delete account" subtitle="Permanently remove your profile and data" destructive icon={<Trash2 size={18} color={colors.danger} />} onPress={() => setDeleteOpen(true)} />
        </ListGroup>
      </View>

      <ChangePasswordSheet visible={passwordOpen} onClose={() => setPasswordOpen(false)} onChanged={endLocalSession} />
      <DeleteAccountSheet visible={deleteOpen} onClose={() => setDeleteOpen(false)} />
    </Screen>
  );
}

function ChangePasswordSheet({ visible, onClose, onChanged }: { visible: boolean; onClose: () => void; onChanged: () => Promise<void> }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const change = useChangePassword();
  const problem = next.length > 0 ? passwordProblem(next) : null;

  // Every way out clears the form, so it opens clean next time.
  const close = () => {
    onClose();
    setCurrent('');
    setNext('');
    change.reset();
  };

  const submit = () =>
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: async () => {
          close();
          toast.success('Password changed. Sign in again with your new password.');
          // Changing the password signs out every session, this one included.
          await onChanged();
        },
      },
    );

  return (
    <Sheet visible={visible} onClose={close} title="Change password">
      <View style={styles.sheet}>
        <Input label="Current password" password value={current} onChangeText={setCurrent} autoComplete="current-password" textContentType="password" />
        <Input
          label="New password"
          password
          value={next}
          onChangeText={setNext}
          autoComplete="new-password"
          textContentType="newPassword"
          hint="At least 8 characters, with a letter and a number"
          error={problem ?? (change.isError ? errorMessage(change.error) : null)}
        />
        <Text variant="caption" tone="faint" center>
          You’ll be signed out on every device, including this one.
        </Text>
        <Button title="Change password" onPress={submit} loading={change.isPending} disabled={!current || !next || Boolean(problem)} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  groups: { gap: spacing.xl, paddingBottom: spacing.xl },
  sheet: { gap: spacing.md },
});
