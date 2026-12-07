import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInputInstance } from 'react-native';
import { Link, router } from 'expo-router';
import { Lock, Mail } from 'lucide-react-native';
import { Button, Header, Input, Screen, Text } from '@/components/ui';
import { useSignIn } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import { colors, spacing } from '@/theme/tokens';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInputInstance>(null);
  const signIn = useSignIn();

  const submit = () => {
    if (!email.trim() || !password) return;
    signIn.mutate({ email: email.trim(), password }, { onSuccess: () => router.replace('/') });
  };

  return (
    <Screen keyboard scroll footer={<Button title="Sign in" onPress={submit} loading={signIn.isPending} disabled={!email || !password} />}>
      <Header />
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">
          Welcome back
        </Text>
        <Text variant="body" tone="muted">
          Sign in to see who’s around.
        </Text>
      </View>
      <View style={styles.form}>
        <Input
          label="Email"
          icon={<Mail size={18} color={colors.textMuted} />}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          placeholder="you@example.com"
        />
        <Input
          ref={passwordRef}
          label="Password"
          icon={<Lock size={18} color={colors.textMuted} />}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          placeholder="Your password"
          error={signIn.isError ? errorMessage(signIn.error) : null}
        />
        <Link href="/forgot-password" style={styles.link}>
          <Text variant="callout" tone="accent">
            Forgot your password?
          </Text>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xxxl },
  form: { gap: spacing.sm },
  link: { alignSelf: 'flex-start', paddingVertical: spacing.sm },
});
