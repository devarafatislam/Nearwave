import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Text, toast } from '@/components/ui';
import { CodeInput } from '@/components/forms/CodeInput';
import { OnboardingShell } from '@/components/forms/OnboardingShell';
import { useMe, useResendCode, useVerifyEmail } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { spacing } from '@/theme/tokens';

export default function VerifyEmail() {
  const me = useMe();
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(60);
  const verify = useVerifyEmail();
  const resend = useResendCode();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const submit = (value = code) => {
    if (value.length !== 6) return;
    verify.mutate(value, { onSuccess: () => router.replace('/profile-setup'), onError: () => setCode('') });
  };

  return (
    <OnboardingShell
      step={1}
      title="Confirm your email"
      subtitle={`We sent a 6-digit code to ${me.data?.email ?? 'your inbox'}. It expires in 15 minutes.`}
      footer={<Button title="Verify" onPress={() => submit()} loading={verify.isPending} disabled={code.length !== 6} />}
    >
      <CodeInput
        value={code}
        onChange={(value) => {
          setCode(value);
          if (value.length === 6) submit(value);
        }}
        error={verify.isError ? errorMessage(verify.error) : null}
      />
      <View style={styles.resend}>
        <Text variant="callout" tone="muted">
          Didn’t get it? Check spam, or
        </Text>
        <Button
          title={cooldown > 0 ? `Resend in ${cooldown}s` : 'Send a new code'}
          variant="ghost"
          size="sm"
          fullWidth={false}
          disabled={cooldown > 0}
          loading={resend.isPending}
          onPress={() =>
            resend.mutate(undefined, {
              onSuccess: () => {
                setCooldown(60);
                toast.success('New code sent');
              },
              onError: (error) => toast.error(errorMessage(error)),
            })
          }
        />
      </View>
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  resend: { alignItems: 'center', marginTop: spacing.xxl, gap: spacing.xs },
});
