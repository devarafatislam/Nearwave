import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { CalendarDays, ChevronLeft, Ellipsis, Hand, MapPin, MessageCircle, UserCheck, UserPlus, UserRound, UserX } from 'lucide-react-native';
import { Banner, Button, Chip, EmptyState, IconButton, ListRow, Screen, Skeleton, StatusDot, Text, VerifiedBadge, toast } from '@/components/ui';
import { SafetySheet, SHEET_CLOSE_MS } from '@/components/safety/SafetySheet';
import { PrivateAlbumSection } from '@/components/privateAlbum/PrivateAlbumSection';
import { PhotoCarousel } from '@/components/profile/PhotoCarousel';
import { IdentityChips, LookingForChips } from '@/components/profile/IdentityChips';
import { StatsRow } from '@/components/profile/StatsRow';
import { MomentCard } from '@/components/moments/MomentCard';
import { MomentMenu } from '@/components/moments/MomentMenu';
import { ImageViewer } from '@/components/chat/ImageViewer';
import { useOpenConversation, useUserProfile, useWave } from '@/api/hooks';
import { useFollowToggle, useUserMoments } from '@/api/community';
import { useOnline } from '@/api/realtime';
import { ApiError, errorMessage } from '@/api/client';
import type { Moment, UserProfile } from '@/api/types';
import { activityLabel } from '@/lib/format';
import { colors, gradients, radii, spacing } from '@/theme/tokens';

const WAVE_COOLDOWN_MS = 24 * 60 * 60_000;

export default function Profile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useUserProfile(id);

  if (profile.isPending) return <ProfileSkeleton />;
  if (profile.isError || !profile.data) {
    const gone = profile.error instanceof ApiError && (profile.error.status === 404 || profile.error.status === 403);
    return (
      <Screen contentStyle={styles.center}>
        <EmptyState
          icon={<UserX size={34} color={colors.text} />}
          title={gone ? 'Profile unavailable' : 'Couldn’t load profile'}
          message={gone ? 'This person may have left Nearwave, or isn’t visible to you right now.' : errorMessage(profile.error)}
          actionLabel={gone ? 'Go back' : 'Try again'}
          onAction={gone ? () => goBack('/nearby') : () => void profile.refetch()}
        />
      </Screen>
    );
  }
  return <ProfileView profile={profile.data} />;
}

function ProfileView({ profile }: { profile: UserProfile }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const online = useOnline(profile.id, profile.online);
  const [menuOpen, setMenuOpen] = useState(false);
  const [momentMenu, setMomentMenu] = useState<Moment | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  // Read the clock once per visit (render must stay pure); a wave sent now is newer and still counts.
  const [openedAt] = useState(() => Date.now());
  const wave = useWave(profile.id);
  const follow = useFollowToggle(profile.id);
  const openChat = useOpenConversation();
  const moments = useUserMoments(profile.id, profile.stats.moments > 0);
  const momentItems = useMemo(() => moments.data?.pages.flatMap((p) => p.items) ?? [], [moments.data]);
  const rel = profile.relationship;
  const heroHeight = Math.min(width * 1.25, 600);
  const activity = activityLabel(online, profile.lastActiveAt);
  const recentlyWaved = rel.wavedAt !== null && openedAt - new Date(rel.wavedAt).getTime() < WAVE_COOLDOWN_MS;
  const photos = profile.photos.length ? profile.photos : profile.photoUrl ? [{ url: profile.photoUrl, tint: profile.photoTint }] : [];
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/nearby'));

  const doWave = () =>
    wave.mutate(undefined, {
      onSuccess: () => toast.success(`You waved at ${profile.displayName} 👋`),
      onError: (e) => toast.error(errorMessage(e)),
    });

  const toggleFollow = () =>
    follow.mutate(!rel.following, {
      onSuccess: (result) => {
        if (result.following) toast.success(`You’re following ${profile.displayName}`);
      },
      onError: (e) => toast.error(errorMessage(e)),
    });

  // Messages go straight through: opening the chat creates it on the server if the rules allow.
  const startChat = () =>
    openChat.mutate(profile.id, {
      onSuccess: ({ conversationId }) => router.push(`/chat/${conversationId}`),
      onError: (e) => toast.error(errorMessage(e)),
    });

  let primary: React.ReactNode;
  if (rel.isSelf) {
    primary = <Button title="Edit profile" variant="secondary" onPress={() => router.push('/settings/edit-profile')} />;
  } else if (rel.conversationId) {
    const conversationId = rel.conversationId;
    primary = <Button title="Message" icon={<MessageCircle size={18} color={colors.textOnAccent} />} onPress={() => router.push(`/chat/${conversationId}`)} />;
  } else if (rel.canMessage) {
    primary = <Button title="Message" icon={<MessageCircle size={18} color={colors.textOnAccent} />} onPress={startChat} loading={openChat.isPending} />;
  } else {
    primary = <Button title="Not taking new messages" variant="secondary" disabled />;
  }

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}>
        <View style={[styles.hero, { height: heroHeight }]}>
          <PhotoCarousel photos={photos} width={width} height={heroHeight} name={profile.displayName} tint={profile.photoTint} dotsTop={insets.top + 58} />
          <LinearGradient colors={gradients.photoScrim} style={styles.heroScrim} pointerEvents="none" />
          <View style={styles.heroText} pointerEvents="none">
            <View style={styles.nameRow}>
              <Text variant="display" style={styles.flexShrink} numberOfLines={2} accessibilityRole="header">
                {profile.displayName}
                {profile.age !== null ? <Text variant="display" tone="secondary">{`, ${profile.age}`}</Text> : null}
              </Text>
              {profile.verified ? <VerifiedBadge size={24} /> : null}
            </View>
            <View style={styles.metaRow}>
              {activity ? (
                <View style={styles.meta}>
                  {online ? <StatusDot online size={9} /> : null}
                  <Text variant="callout" tone={online ? 'online' : 'secondary'}>
                    {activity}
                  </Text>
                </View>
              ) : null}
              {profile.distance ? (
                <View style={styles.meta}>
                  <MapPin size={14} color={colors.textSecondary} />
                  <Text variant="callout" tone="secondary">
                    {profile.distance.label} away
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <Animated.View entering={FadeInDown.duration(320)} style={styles.body}>
          <View style={styles.statsRow}>
            <View style={styles.flex}>
              <StatsRow
                stats={[
                  { label: 'Followers', value: profile.stats.followers, onPress: rel.isSelf ? () => router.push('/people/followers') : undefined },
                  { label: 'Following', value: profile.stats.following, onPress: rel.isSelf ? () => router.push('/people/following') : undefined },
                  { label: 'Moments', value: profile.stats.moments },
                ]}
              />
            </View>
            {rel.isSelf ? null : rel.following ? (
              <Button title="Following" variant="secondary" size="sm" fullWidth={false} icon={<UserCheck size={16} color={colors.text} />} onPress={toggleFollow} accessibilityHint="Unfollow" />
            ) : (
              <Button title={rel.followsMe ? 'Follow back' : 'Follow'} size="sm" fullWidth={false} icon={<UserPlus size={16} color={colors.textOnAccent} />} onPress={toggleFollow} />
            )}
          </View>

          {rel.isSelf ? <Banner icon={<UserRound size={18} color={colors.textSecondary} />} message="This is how other people see your profile." /> : null}
          {rel.wavedAtMe && !rel.isSelf ? (
            <Banner icon={<Text variant="subheading">👋</Text>} message={`${profile.displayName} waved at you.`} actionLabel={recentlyWaved ? undefined : 'Wave back'} onAction={doWave} />
          ) : null}

          <IdentityChips details={profile.details} pronouns={profile.pronouns} />

          {profile.bio ? (
            <View style={styles.section}>
              <Text variant="overline" tone="muted">
                About
              </Text>
              <Text variant="body" style={styles.bio}>
                {profile.bio}
              </Text>
            </View>
          ) : null}

          <PrivateAlbumSection userId={profile.id} name={profile.displayName} isSelf={rel.isSelf} album={profile.privateAlbum} horizontalPadding={spacing.xl} />

          {profile.details.lookingFor.length ? (
            <View style={styles.section}>
              <Text variant="overline" tone="muted">
                Looking for
              </Text>
              <LookingForChips values={profile.details.lookingFor} />
            </View>
          ) : null}

          {profile.interests.length ? (
            <View style={styles.section}>
              <Text variant="overline" tone="muted">
                Into
              </Text>
              <View style={styles.chips}>
                {profile.interests.map((interest) => (
                  <Chip key={interest.id} label={interest.label} emoji={interest.emoji} size="sm" />
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.facts}>
            <ListRow
              title="Member since"
              value={new Date(profile.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              icon={<CalendarDays size={18} color={colors.textSecondary} />}
            />
          </View>
        </Animated.View>

        {momentItems.length ? (
          <View>
            <Text variant="overline" tone="muted" style={styles.momentsTitle}>
              {rel.isSelf ? 'Your moments' : `${profile.displayName}’s moments`}
            </Text>
            {momentItems.map((moment) => (
              <MomentCard key={moment.id} moment={moment} onOpenPhoto={setViewer} onMenu={setMomentMenu} />
            ))}
            {moments.hasNextPage ? (
              <View style={styles.moreMoments}>
                <Button title="Show more moments" variant="ghost" size="md" onPress={() => void moments.fetchNextPage()} loading={moments.isFetchingNextPage} />
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + spacing.xs }]}>
        <IconButton variant="glass" icon={<ChevronLeft size={22} color={colors.text} />} label="Go back" onPress={leave} />
        {rel.isSelf ? null : <IconButton variant="glass" icon={<Ellipsis size={22} color={colors.text} />} label="More options" onPress={() => setMenuOpen(true)} />}
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.md }]}>
        <LinearGradient colors={['rgba(7,7,11,0)', colors.background]} style={styles.actionsFade} pointerEvents="none" />
        <View style={styles.actionsRow}>
          {rel.isSelf ? null : (
            <IconButton
              icon={<Hand size={22} color={recentlyWaved ? colors.textFaint : colors.text} />}
              label={recentlyWaved ? 'Waved' : `Wave at ${profile.displayName}`}
              size={56}
              onPress={recentlyWaved || wave.isPending ? undefined : doWave}
              style={recentlyWaved && styles.waved}
            />
          )}
          <View style={styles.flex}>{primary}</View>
        </View>
      </View>

      <SafetySheet visible={menuOpen} onClose={() => setMenuOpen(false)} user={profile} onBlocked={leave}>
        {rel.conversationId ? (
          <ListRow
            title="Open chat"
            icon={<MessageCircle size={18} color={colors.text} />}
            onPress={() => {
              setMenuOpen(false);
              setTimeout(() => router.push(`/chat/${rel.conversationId}`), SHEET_CLOSE_MS);
            }}
          />
        ) : null}
      </SafetySheet>
      <MomentMenu moment={momentMenu} onClose={() => setMomentMenu(null)} onDeleted={rel.isSelf ? undefined : leave} />
      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

function ProfileSkeleton() {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.root}>
      <Skeleton width="100%" height={Math.min(width * 1.25, 600)} radius={0} />
      <View style={[styles.body, { gap: spacing.md }]}>
        <Skeleton width="60%" height={34} />
        <Skeleton width="40%" height={18} />
        <Skeleton width="100%" height={80} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: 'center' },
  hero: { width: '100%', overflow: 'hidden', borderBottomLeftRadius: radii.xl, borderBottomRightRadius: radii.xl },
  heroScrim: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '50%' },
  heroText: { position: 'absolute', left: spacing.xl, right: spacing.xl, bottom: spacing.xl, gap: spacing.sm },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  body: { padding: spacing.xl, gap: spacing.xl },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  section: { gap: spacing.sm },
  bio: { fontSize: 16, lineHeight: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  facts: { backgroundColor: colors.surface, borderRadius: radii.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  momentsTitle: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xs },
  moreMoments: { paddingHorizontal: spacing.xl, paddingTop: spacing.md },
  topBar: { position: 'absolute', left: spacing.lg, right: spacing.lg, flexDirection: 'row', justifyContent: 'space-between' },
  actions: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.xl },
  actionsFade: { position: 'absolute', left: 0, right: 0, top: -40, bottom: 0 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  waved: { opacity: 0.6 },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
});
