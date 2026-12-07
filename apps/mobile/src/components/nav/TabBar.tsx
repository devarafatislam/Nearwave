import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Compass, MessageCircle, Radar, Sparkles, type LucideIcon } from 'lucide-react-native';
import { Avatar, Text } from '@/components/ui';
import { useBadges, useMe } from '@/api/hooks';
import { colors, gradients, radii, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

const BAR_HEIGHT = 62;

/** Space the floating tab bar takes at the bottom of a tab screen. */
export function useTabBarInset() {
  const insets = useSafeAreaInsets();
  return BAR_HEIGHT + Math.max(insets.bottom, spacing.sm);
}

const TABS: Record<string, { label: string; icon?: LucideIcon }> = {
  nearby: { label: 'Nearby', icon: Radar },
  moments: { label: 'Moments', icon: Sparkles },
  discover: { label: 'Discover', icon: Compass },
  messages: { label: 'Messages', icon: MessageCircle },
  profile: { label: 'Me' },
};

/** Glass tab bar: the active tab sits on a gradient pill; badges update live. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const badges = useBadges();
  const me = useMe();

  const badgeFor = (name: string) => {
    if (!badges.data) return 0;
    if (name === 'messages') return badges.data.messages;
    if (name === 'profile') return badges.data.albumRequests;
    if (name === 'discover') return badges.data.waves;
    return 0;
  };

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
      {Platform.OS === 'ios' ? (
        <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.androidGlass]} />
      )}
      <View style={styles.hairline} />
      <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const focused = state.index === index;
          const badge = badgeFor(route.name);
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) {
              void Haptics.selectionAsync();
              navigateToTab(route.key);
            }
          };
          const Icon = tab.icon;
          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${tab.label}, ${badge} new` : tab.label}
            >
              <View style={styles.iconSlot}>
                {focused && Icon ? (
                  <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.pill, behindContent]} />
                ) : null}
                {Icon ? (
                  <Icon size={22} color={focused ? colors.textOnAccent : colors.textFaint} strokeWidth={focused ? 2.4 : 1.9} />
                ) : (
                  <View style={[styles.avatarWrap, focused && styles.avatarFocused]}>
                    <Avatar uri={me.data?.profile?.photoUrl} name={me.data?.profile?.displayName ?? 'Me'} tint={me.data?.profile?.photoTint} size={24} />
                  </View>
                )}
                {badge ? (
                  <View style={styles.badge}>
                    <Text variant="caption" tone="onAccent" style={styles.badgeText}>
                      {badge > 99 ? '99+' : badge}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="caption" tone={focused ? 'default' : 'faint'} style={[styles.label, focused && styles.labelFocused]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  androidGlass: { backgroundColor: 'rgba(10,10,15,0.94)' },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong },
  row: { flexDirection: 'row', height: BAR_HEIGHT },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  iconSlot: { width: 52, height: 30, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radii.pill },
  avatarWrap: { borderRadius: radii.pill, borderWidth: 2, borderColor: 'transparent', padding: 1 },
  avatarFocused: { borderColor: colors.accent },
  badge: {
    position: 'absolute',
    top: -5,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  badgeText: { fontSize: 10, lineHeight: 12 },
  label: { fontSize: 11, lineHeight: 13 },
  labelFocused: { fontFamily: 'InterTight_600SemiBold' },
});
