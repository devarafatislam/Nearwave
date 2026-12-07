import { StyleSheet, View } from 'react-native';
import { Ban, Coffee, Flag, Lock, MapPinOff, MessageCircle, Siren } from 'lucide-react-native';
import { Header, Screen, Text } from '@/components/ui';
import { colors, radii, spacing } from '@/theme/tokens';

const TIPS = [
  { icon: MessageCircle, title: 'Take your time', text: 'Chat in Nearwave until you feel comfortable. Anyone who pushes to move to another app fast deserves a second look.' },
  { icon: Lock, title: 'Keep personal details private', text: 'Don’t share your address, workplace, financial details or passwords. Nearwave staff will never ask for your password.' },
  { icon: MapPinOff, title: 'Your location stays approximate', text: 'Nearwave only ever shows a rounded distance. Be careful about sharing exact places in chat until you trust someone.' },
  { icon: Coffee, title: 'Meet in public', text: 'For a first meeting, pick a busy public place, tell a friend where you’ll be, and arrange your own way there and back.' },
  { icon: Ban, title: 'Block without explaining', text: 'If something feels off, block. The other person isn’t told, and they can’t see or contact you any more.' },
  { icon: Flag, title: 'Report what isn’t right', text: 'Harassment, scams, fake profiles or anyone who may be under 18: report it from their profile or the chat. Reports are confidential.' },
  { icon: Siren, title: 'If you’re in danger', text: 'Contact your local emergency services straight away.' },
];

export default function Safety() {
  return (
    <Screen scroll>
      <Header title="Safety tips" />
      <Text variant="title" style={styles.lede}>
        Meeting new people should feel good. A few habits help keep it that way.
      </Text>
      <View style={styles.list}>
        {TIPS.map(({ icon: Icon, title, text }) => (
          <View key={title} style={styles.tip}>
            <View style={styles.icon}>
              <Icon size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text variant="subheading">{title}</Text>
              <Text variant="callout" tone="secondary">
                {text}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lede: { marginVertical: spacing.lg },
  list: { gap: spacing.md, paddingBottom: spacing.xl },
  tip: {
    flexDirection: 'row',
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  icon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
});
