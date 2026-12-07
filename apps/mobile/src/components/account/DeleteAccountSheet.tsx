import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Input, Sheet, Text, toast } from '@/components/ui';
import { useDeleteAccount } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { useAuth } from '@/stores/auth';
import { spacing } from '@/theme/tokens';

/**
 * Permanent account deletion. Works for suspended accounts too (the API allows it), so anyone can
 * always remove their data. Asks for the password so a borrowed, unlocked phone can't do it.
 */
export function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [password, setPassword] = useState('');
  const remove = useDeleteAccount();

  // Every way out clears the form, so it opens clean next time.
  const close = () => {
    onClose();
    setPassword('');
    remove.reset();
  };

  const submit = () =>
    remove.mutate(password, {
      onSuccess: async () => {
        close();
        // The server already revoked every session: just forget them here.
        await useAuth.getState().clear();
        qc.clear();
        toast.success('Your account has been deleted');
      },
    });

  return (
    <Sheet visible={visible} onClose={close} title="Delete your account">
      <View style={styles.body}>
        <Text variant="callout" tone="muted" center>
          This permanently deletes your profile, photos, location, chats and private photos. It can’t be undone.
        </Text>
        <Input
          label="Password"
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          textContentType="password"
          error={remove.isError ? errorMessage(remove.error) : null}
        />
        <Button title="Delete permanently" variant="danger" onPress={submit} loading={remove.isPending} disabled={password.length === 0} />
        <Button title="Keep my account" variant="ghost" size="md" onPress={close} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
});
