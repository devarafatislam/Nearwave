import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type TextInputInstance } from 'react-native';
import { router } from 'expo-router';
import { Check, Lock, Mail } from 'lucide-react-native';
import { Button, Header, Input, Screen, Text } from '@/components/ui';
import { useRegister } from '@/api/hooks';
import { ApiError, errorMessage } from '@/api/client';
import { colors, radii, spacing } from '@/theme/tokens';

function passwordIssues(password: string) {
  return [
    { ok: password.length >= 8, label: '8+ characters' },
    { ok: /[A-Za-z]/.test(password), label: 'A letter' },
    { ok: /[0-9]/.test(password), label: 'A number' },
  ];
}

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const register = useRegister();
  const checks = passwordIssues(password);
  const valid = /\S+@\S+\.\S+/.test(email) && checks.every((c) => c.ok) && accepted;

  const submit = () => {
    if (!valid) return;
    register.mutate({ email: email.trim(), password, acceptTerms: true }, { onSuccess: () => router.replace('/') });
  };
  const error = register.error;

  return (
    <Screen keyboard scroll footer={<Button title="Create account" onPress={submit} loading={register.isPending} disabled={!valid} />}>
      <Header />
      <View style={styles.head}>
        <Text variant="display" accessibilityRole="header">
          Create your account
        </Text>
        <Text variant="body" tone="muted">
          It takes about a minute. We’ll email you a code to confirm it’s you.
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
          error={error instanceof ApiError && error.code === 'email_taken' ? 'That email already has an account. Try signing in.' : null}
        />
        <Input
          ref={passwordRef}
          label="Password"
          icon={<Lock size={18} color={colors.textMuted} />}
          password
          value={password}
          onChangeText={setPassword}
          autoComplete="new-password"
          textContentType="newPassword"
          placeholder="Choose a password"
        />
        <View style={styles.checks}>
          {checks.map((c) => (
            <View key={c.label} style={styles.check}>
              <View style={[styles.checkDot, c.ok && styles.checkDotOk]}>{c.ok ? <Check size={10} color="#07070B" strokeWidth={3} /> : null}</View>
              <Text variant="caption" tone={c.ok ? 'default' : 'faint'}>
                {c.label}
              </Text>
            </View>
          ))}
        </View>

        <Pressable
          style={styles.terms}
          onPress={() => setAccepted((v) => !v)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted }}
          accessibilityLabel="I am 18 or older and accept the Terms and Privacy Policy"
        >
          <View style={[styles.box, accepted && styles.boxOn]}>{accepted ? <Check size={14} color="#fff" strokeWidth={3} /> : null}</View>
          <Text variant="callout" tone="secondary" style={{ flex: 1 }}>
            I’m 18 or older and I accept the <Text variant="callout" tone="accent">Terms</Text> and{' '}
            <Text variant="callout" tone="accent">Privacy Policy</Text>.
          </Text>
        </Pressable>
        {error && !(error instanceof ApiError && error.code === 'email_taken') ? (
          <Text variant="callout" tone="danger">
            {errorMessage(error)}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.xxl },
  form: { gap: spacing.sm },
  checks: { flexDirection: 'row', gap: spacing.lg, marginTop: -spacing.xs, marginLeft: spacing.xs },
  check: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center' },
  checkDotOk: { backgroundColor: colors.online, borderColor: colors.online },
  terms: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', marginTop: spacing.xl, paddingVertical: spacing.xs },
  box: { width: 24, height: 24, borderRadius: radii.xs - 2, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
