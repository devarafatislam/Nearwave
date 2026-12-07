import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, gradients, spacing } from '@/theme/tokens';

export interface ScreenProps {
  children: ReactNode;
  /** Wrap content in a ScrollView (forms, settings). */
  scroll?: boolean;
  /** Avoid the keyboard (forms). */
  keyboard?: boolean;
  edges?: Edge[];
  padded?: boolean;
  /** Subtle top glow behind the content. */
  glow?: boolean;
  footer?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Every screen sits on this: dark canvas, safe areas (Android is edge-to-edge), optional scroll/keyboard. */
export function Screen({ children, scroll, keyboard, edges = ['top', 'bottom'], padded = true, glow, footer, contentStyle }: ScreenProps) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[padded && styles.padded, styles.scrollContent, contentStyle]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.fill, padded && styles.padded, contentStyle]}>{children}</View>
  );
  const inner = (
    <>
      {body}
      {footer ? <View style={[styles.footer, padded && styles.footerPadded]}>{footer}</View> : null}
    </>
  );
  return (
    <View style={styles.root}>
      {glow ? <LinearGradient colors={gradients.canvas} style={styles.glow} /> : null}
      <SafeAreaView style={styles.fill} edges={edges}>
        {keyboard ? (
          // Android is edge-to-edge, where the window no longer resizes for the keyboard: pad on both platforms.
          <KeyboardAvoidingView style={styles.fill} behavior="padding">
            {inner}
          </KeyboardAvoidingView>
        ) : (
          inner
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  padded: { paddingHorizontal: spacing.xl },
  scrollContent: { paddingBottom: spacing.xxxl, flexGrow: 1 },
  glow: { position: 'absolute', top: 0, left: 0, right: 0, height: 360 },
  footer: { paddingTop: spacing.md, paddingBottom: spacing.sm },
  footerPadded: { paddingHorizontal: spacing.xl },
});
