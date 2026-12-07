import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Ban,
  Crown,
  Eye,
  Footprints,
  Hand,
  KeyRound,
  Lock,
  LifeBuoy,
  LogOut,
  MapPin,
  Pencil,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react-native';
import { Avatar, Button, IconButton, ListGroup, ListRow, PressableScale, Text, Toggle, VerifiedBadge, confirm, toast } from '@/components/ui';
import { useTabBarInset } from '@/components/nav/TabBar';
import { StatsRow } from '@/components/profile/StatsRow';
import { IdentityChips } from '@/components/profile/IdentityChips';
import { signOut, useBadges, useMe, usePauseLocation, usePrivacy, useUpdatePrivacy } from '@/api/hooks';
import { errorMessage } from '@/api/client';
import type { PremiumFeature } from '@/api/types';
import { useEnableLocation } from '@/features/location';
import { sinceLabel } from '@/lib/format';
import { colors, gradients, radii, spacing } from '@/theme/tokens';
import { behindContent } from '@/components/ui/layers';

const PLUS_FEATURES: Record<PremiumFeature, string> = {
  see_visitors: 'See who viewed you',
  incognito: 'Browse hidden',
  advanced_filters: 'Advanced filters',
  flash_photos: 'Flash photos',
  extra_photos: '6 profile photos',
  private_album: 'Private album',
};

export default function MeTab() {
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const badges = useBadges();
  const privacy = usePrivacy();
  const updatePrivacy = useUpdatePrivacy();
  const pause = usePauseLocation();
  const location = useEnableLocation();
  const bottomInset = useTabBarInset();
  const account = me.data;
  const profile = account?.profile;
  if (!account) return <View style={styles.root} />;

  const sharing = account.locationSharing;
  const toggleSharing = (next: boolean) => {
    if (next) void location.enable();
    else
      pause.mutate(undefined, {
        onSuccess: () => toast.success('Location paused. You’re hidden from Nearby.'),
        onError: (e) => toast.error(errorMessage(e)),
      });
  };

  const doSignOut = async () => {
    const ok = await confirm({ title: 'Sign out?', message: 'You can sign back in any time.', confirmLabel: 'Sign out', destructive: true });
    if (ok) await signOut(qc);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={{ paddingBottom: bottomInset + spacing.xl }} showsVerticalScrollIndicator={false}>
        <View style={[styles.cover, { paddingTop: insets.top + spacing.md }]}>
          <LinearGradient colors={gradients.heroGlow} start={{ x: 0.1, y: 0 }} end={{ x: 0.7, y: 1 }} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={gradients.pride} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.stripe, { top: insets.top }]} />
          <View style={styles.coverTop}>
            <Text variant="overline" tone="secondary">
              Me
            </Text>
            <IconButton variant="glass" icon={<Pencil size={18} color={colors.text} />} label="Edit profile" onPress={() => router.push('/settings/edit-profile')} />
          </View>

          <PressableScale onPress={() => router.push(`/user/${account.id}`)} style={styles.identity} accessibilityLabel="Preview your profile" scaleTo={0.985}>
            <Avatar uri={profile?.photoUrl} name={profile?.displayName ?? 'You'} tint={profile?.photoTint} size={92} ring />
            <View style={styles.identityText}>
              <View style={styles.nameRow}>
                <Text variant="title" numberOfLines={1} style={styles.shrink}>
                  {profile?.displayName}
                  {account.age !== null ? <Text variant="title" tone="secondary">{`, ${account.age}`}</Text> : null}
                </Text>
                {account.verified ? <VerifiedBadge size={20} /> : null}
              </View>
              <View style={styles.preview}>
                <Eye size={14} color={colors.accent} />
                <Text variant="caption" tone="accent">
                  See how others see you
                </Text>
              </View>
            </View>
          </PressableScale>

          {profile ? <IdentityChips details={profile.details} pronouns={profile.pronouns} /> : null}

          <View style={styles.statsCard}>
            <StatsRow
              stats={[
                { label: 'Followers', value: account.stats.followers, onPress: () => router.push('/people/followers') },
                { label: 'Following', value: account.stats.following, onPress: () => router.push('/people/following') },
                { label: 'Moments', value: account.stats.moments, onPress: () => router.push(`/user/${account.id}`) },
              ]}
            />
          </View>
        </View>

        <View style={styles.content}>
          <PlusCard features={account.membership.features} allFree={account.membership.allFeaturesFree} />

          <View style={styles.tiles}>
            <Tile icon={<Lock size={22} color={colors.text} />} label="Private" count={badges.data?.albumRequests} onPress={() => router.push('/private-album')} />
            <Tile icon={<Hand size={22} color={colors.text} />} label="Waves" count={badges.data?.waves} onPress={() => router.push('/waves')} />
            <Tile icon={<Footprints size={22} color={colors.text} />} label="Visitors" onPress={() => router.push('/visitors')} />
            <Tile icon={<Sparkles size={22} color={colors.text} />} label="Post" onPress={() => router.push('/moments/new')} />
          </View>

          <Button title="Edit profile" variant="secondary" size="md" icon={<Pencil size={16} color={colors.text} />} onPress={() => router.push('/settings/edit-profile')} />

          <ListGroup title="Visibility" footer="Nearby only ever shows a rounded distance like “3 km”. Your exact location is never shown to anyone.">
            <ListRow
              title="Share location"
              subtitle={sharing ? `On while the app is open${account.locationUpdatedAt ? ` · updated ${sinceLabel(account.locationUpdatedAt)}` : ''}` : 'Paused: you’re hidden from Nearby'}
              icon={<MapPin size={18} color={sharing ? colors.online : colors.textSecondary} />}
              trailing={<Toggle value={sharing} onChange={toggleSharing} label="Share location" />}
            />
            <ListRow
              title="Show me in Nearby"
              subtitle="Turn off to browse without being seen"
              icon={<Eye size={18} color={colors.textSecondary} />}
              trailing={
                <Toggle
                  value={privacy.data?.discoverable ?? true}
                  onChange={(discoverable) => updatePrivacy.mutate({ discoverable }, { onError: (e) => toast.error(errorMessage(e)) })}
                  label="Show me in Nearby"
                />
              }
            />
          </ListGroup>

          <ListGroup title="Privacy & safety">
            <ListRow title="Privacy" subtitle="Distance, online status, receipts, messages" icon={<SlidersHorizontal size={18} color={colors.textSecondary} />} onPress={() => router.push('/settings/privacy')} />
            <ListRow title="Location" icon={<MapPin size={18} color={colors.textSecondary} />} onPress={() => router.push('/settings/location')} />
            <ListRow title="Blocked people" icon={<Ban size={18} color={colors.textSecondary} />} onPress={() => router.push('/settings/blocked')} />
            <ListRow title="Safety tips" icon={<LifeBuoy size={18} color={colors.textSecondary} />} onPress={() => router.push('/settings/safety')} />
          </ListGroup>

          {account.role === 'ADMIN' ? (
            <ListGroup title="Team">
              <ListRow title="Admin panel" subtitle="Reports, members and account actions" icon={<ShieldAlert size={18} color={colors.accent} />} onPress={() => router.push('/admin')} />
            </ListGroup>
          ) : null}

          <ListGroup title="Account">
            <ListRow title="Account & security" subtitle={account.email} icon={<KeyRound size={18} color={colors.textSecondary} />} onPress={() => router.push('/settings/account')} />
            <ListRow title="Sign out" icon={<LogOut size={18} color={colors.danger} />} destructive onPress={() => void doSignOut()} />
          </ListGroup>

          <View style={styles.footer}>
            <ShieldCheck size={16} color={colors.textFaint} />
            <Text variant="caption" tone="faint">
              Nearwave · Member since {new Date(account.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/** The future paid plan, shown honestly: today every feature in it is free for everyone. */
function PlusCard({ features, allFree }: { features: PremiumFeature[]; allFree: boolean }) {
  return (
    <View style={styles.plus}>
      <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, behindContent]} />
      <View style={styles.plusHead}>
        <Crown size={20} color={colors.textOnAccent} />
        <Text variant="subheading" tone="onAccent">
          Nearwave Plus
        </Text>
        <View style={styles.plusBadge}>
          <Text variant="caption" tone="onAccent" style={styles.plusBadgeText}>
            {allFree ? 'FREE AT LAUNCH' : 'UNLOCKED'}
          </Text>
        </View>
      </View>
      <Text variant="callout" tone="onAccent" style={styles.plusLede}>
        {allFree ? 'Every feature is free for everyone while we launch. Enjoy it all.' : 'Your plan includes these features.'}
      </Text>
      <View style={styles.plusList}>
        {features.map((feature) => (
          <View key={feature} style={styles.plusItem}>
            <Text variant="caption" tone="onAccent">
              ✓ {PLUS_FEATURES[feature]}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Tile({ icon, label, count, onPress }: { icon: ReactNode; label: string; count?: number; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} style={styles.tile} accessibilityLabel={count ? `${label}, ${count} new` : label} scaleTo={0.95}>
      <View style={styles.tileIcon}>
        {icon}
        {count ? (
          <View style={styles.tileBadge}>
            <Text variant="caption" tone="onAccent" style={styles.tileBadgeText}>
              {count > 99 ? '99+' : count}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  cover: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg, overflow: 'hidden', borderBottomLeftRadius: radii.xl, borderBottomRightRadius: radii.xl },
  stripe: { position: 'absolute', left: 0, right: 0, height: 3, opacity: 0.9 },
  coverTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  identityText: { flex: 1, gap: spacing.xs },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  shrink: { flexShrink: 1 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statsCard: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(12,12,18,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.xl, gap: spacing.xl },
  plus: { borderRadius: radii.xl, padding: spacing.lg, gap: spacing.sm, overflow: 'hidden' },
  plusHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  plusBadge: { marginLeft: 'auto', paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill, backgroundColor: 'rgba(0,0,0,0.22)' },
  plusBadgeText: { fontSize: 10, letterSpacing: 0.8 },
  plusLede: { opacity: 0.95 },
  plusList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs + 2, marginTop: spacing.xs },
  plusItem: { paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.18)' },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  tileIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  tileBadge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  tileBadgeText: { fontSize: 10, lineHeight: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
