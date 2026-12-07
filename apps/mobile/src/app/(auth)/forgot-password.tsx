import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { Button, Header, Input, Screen, Text, toast } from '@/components/ui';
import { CodeInput } from '@/components/forms/CodeInput';
import { useForgotPassword, useResetPassword } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { colors, spacing } from '@/theme/tokens';

export default function ForgotPassword() {
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const forgot = useForgotPassword();
  const reset = useResetPassword();

  const requestCode = () =>
    forgot.mutate(email.trim(), {
      onSuccess: () => setStep('reset'),
    });

  const submit = () =>
    reset.mutate(
      { email: email.trim(), code, password },
      {
        onSuccess: () => {
          toast.success('Password updated. Sign in with your new password.');
          router.replace('/login');
        },
      },
    );

  if (step === 'email') {
    return (
      <Screen keyboard scroll footer={<Button title="Send reset code" onPress={requestCode} loading={forgot.isPending} disabled={!/\S+@\S+\.\S+/.test(email)} />}>
        <Header />
        <View style={styles.head}>
          <Text variant="display" accessibilityRole="header">
            Reset password
          </Text>
          <Text variant="body" tone="muted">
            Enter your account’s email and we’ll send you a 6-digit code.
          </Text>
        </View>
        <Input
          label="Email"
          icon={<Mail size={18} color={colors.textMuted} />}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@example.com"
          error={forgot.isError ? errorMessage(forgot.error) : null}
        />
      </Screen>
    );
  }

  return (
    <Screen
      keyboard
      scroll
      footer={<Button title="Set new password" onPress={submit} loading={reset.isPending} disabled={code.length !== 6 || password.length < 8} />}
    >
      <Header onBack={() => setStep('email')} />
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">
          Check your inbox
        </Text>
        <Text variant="body" tone="muted">
          If {email.trim()} has an account, a code is on its way. It expires in 15 minutes.
        </Text>
      </View>
      <View style={styles.form}>
        <CodeInput value={code} onChange={setCode} />
        <Input
          label="New password"
          icon={<Lock size={18} color={colors.textMuted} />}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          placeholder="8+ characters, a letter and a number"
          error={reset.isError ? errorMessage(reset.error) : null}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xxl },
  form: { gap: spacing.xl },
});
