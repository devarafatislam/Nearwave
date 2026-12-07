/** Response shapes of the Nearwave API (mirrors apps/api). */

export interface PublicDistance {
  km: number;
  label: string;
}

export interface UserCard {
  id: string;
  displayName: string;
  age: number | null;
  bio: string;
  photoUrl: string | null;
  photoTint: string | null;
  verified: boolean;
  distance: PublicDistance | null;
  online: boolean;
  lastActiveAt: string | null;
}

export interface Interest {
  id: number;
  slug: string;
  label: string;
  emoji: string;
}

export type GenderIdentity = 'MAN' | 'WOMAN' | 'TRANS_MAN' | 'TRANS_WOMAN' | 'NON_BINARY' | 'GENDERQUEER' | 'GENDERFLUID' | 'AGENDER' | 'OTHER';
export type Orientation = 'GAY' | 'LESBIAN' | 'BISEXUAL' | 'PANSEXUAL' | 'QUEER' | 'ASEXUAL' | 'QUESTIONING' | 'OTHER';
export type Position = 'TOP' | 'VERS_TOP' | 'VERSATILE' | 'VERS_BOTTOM' | 'BOTTOM' | 'SIDE';
export type BodyType = 'SLIM' | 'AVERAGE' | 'ATHLETIC' | 'MUSCULAR' | 'STOCKY' | 'LARGE';
export type RelationshipStatus = 'SINGLE' | 'DATING' | 'PARTNERED' | 'MARRIED' | 'OPEN' | 'COMPLICATED';
export type LookingFor = 'CHAT' | 'FRIENDS' | 'DATES' | 'RELATIONSHIP' | 'NETWORKING' | 'MEET_NOW';

/** Optional "about me" details. Every field may be empty: members choose what to share. */
export interface ProfileDetails {
  genderIdentity: GenderIdentity | null;
  orientation: Orientation | null;
  position: Position | null;
  bodyType: BodyType | null;
  relationshipStatus: RelationshipStatus | null;
  lookingFor: LookingFor[];
  heightCm: number | null;
  weightKg: number | null;
}

export interface ProfileStats {
  followers: number;
  following: number;
  moments: number;
}

export interface UserProfile extends UserCard {
  pronouns: string | null;
  details: ProfileDetails;
  /** Main photo first, then the extra photos. */
  photos: { url: string; tint: string | null }[];
  interests: Interest[];
  memberSince: string;
  stats: ProfileStats;
  relationship: {
    isSelf: boolean;
    following: boolean;
    followsMe: boolean;
    conversationId: string | null;
    wavedAt: string | null;
    wavedAtMe: boolean;
    /** Messages go straight through: true when there is a conversation or their setting allows a new one. */
    canMessage: boolean;
  };
  /** Their private album as you may see it: blurred previews until they grant you access. */
  privateAlbum: { count: number; access: AlbumAccess; previews: string[] };
}

/** Your access to someone's private album. */
export type AlbumAccess = 'none' | 'pending' | 'granted';

export interface PrivatePhoto {
  id: string;
  /** Short-lived link; null without access. */
  url: string | null;
  /** A few blurred pixels as a data URI: shown to everyone without access. */
  preview: string;
  tint: string | null;
  width: number;
  height: number;
}

export interface PrivateAlbum {
  count: number;
  access: AlbumAccess;
  photos: PrivatePhoto[];
}

export interface AlbumViewer {
  user: UserCard;
  requestedAt: string;
  grantedAt: string | null;
}

export interface AlbumViewers {
  requests: AlbumViewer[];
  granted: AlbumViewer[];
}

export interface Account {
  id: string;
  email: string;
  role: 'USER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED';
  /** End of a temporary suspension; null otherwise. */
  suspendedUntil: string | null;
  emailVerified: boolean;
  verified: boolean;
  age: number | null;
  onboarded: boolean;
  onboarding: { emailVerified: boolean; profile: boolean; photo: boolean; dateOfBirth: boolean; complete: boolean };
  locationSharing: boolean;
  locationUpdatedAt: string | null;
  profile: {
    displayName: string;
    bio: string;
    pronouns: string | null;
    photoUrl: string | null;
    photoTint: string | null;
    interests: Interest[];
    details: ProfileDetails;
    photos: { id: string; url: string | null; tint: string | null }[];
  } | null;
  stats: ProfileStats & { privatePhotos: number };
  membership: Membership;
  createdAt: string;
}

export type PremiumFeature = 'see_visitors' | 'incognito' | 'advanced_filters' | 'flash_photos' | 'extra_photos' | 'private_album';

/** Everything is free during launch; paid plans will switch individual features off here. */
export interface Membership {
  plan: 'FREE';
  allFeaturesFree: boolean;
  features: PremiumFeature[];
}

export interface AlbumPhoto {
  /** "main" for the main photo. */
  id: string;
  url: string | null;
  tint: string | null;
  isMain: boolean;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Who may start a new conversation with you. */
export type MessagePolicy = 'EVERYONE' | 'VERIFIED_ONLY' | 'NOBODY';

export interface PrivacySettings {
  locationSharing: boolean;
  discoverable: boolean;
  showDistance: boolean;
  showOnlineStatus: boolean;
  showAge: boolean;
  showReadReceipts: boolean;
  shareVisits: boolean;
  whoCanMessage: MessagePolicy;
  radiusKm: number;
  ageMin: number;
  ageMax: number;
}

export type NearbySort = 'distance' | 'active' | 'new';

export interface NearbyFilters {
  radiusKm: number;
  sort: NearbySort;
  online: boolean;
  recent: boolean;
  ageMin: number;
  ageMax: number;
  interest: string | null;
  /** Only people you follow. */
  following: boolean;
  lookingFor: LookingFor[];
  positions: Position[];
  bodyTypes: BodyType[];
  genderIdentities: GenderIdentity[];
  orientations: Orientation[];
  relationshipStatuses: RelationshipStatus[];
  heightMin: number | null;
  heightMax: number | null;
  weightMin: number | null;
  weightMax: number | null;
}

export interface NearbyPage {
  items: UserCard[];
  nextOffset: number | null;
  radiusKm: number;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  kind: 'TEXT' | 'IMAGE';
  body: string | null;
  clientId: string | null;
  createdAt: string;
  /** Null for flash photos: those are only ever delivered once, through "open". */
  image: { url: string; width: number; height: number } | null;
  /** A view-once "flash" photo. */
  viewOnce: boolean;
  /** Flash photos: opened by the recipient (the sender sees it only with mutual read receipts). */
  opened: boolean;
  /** Client-only: optimistic message still being sent, or failed. */
  pending?: 'sending' | 'failed';
}

export interface FlashPhoto {
  mimeType: string;
  width: number;
  height: number;
  /** Base64 image bytes. */
  data: string;
}

export interface ConversationSummary {
  id: string;
  lastMessageAt: string;
  unreadCount: number;
  lastMessage: Message | null;
  user: UserCard | null;
}

export interface ConversationDetail {
  id: string;
  user: UserCard;
  partnerLastReadAt: string | null;
  canSend: boolean;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export type NotificationType =
  | 'NEW_MESSAGE'
  | 'WAVE'
  | 'SYSTEM'
  | 'NEW_FOLLOWER'
  | 'MOMENT_LIKE'
  | 'MOMENT_COMMENT'
  | 'ALBUM_ACCESS_REQUEST'
  | 'ALBUM_ACCESS_GRANTED';

export interface AppNotification {
  id: string;
  type: NotificationType;
  data: Record<string, string>;
  read: boolean;
  createdAt: string;
  actor: UserCard | null;
}

export interface Badges {
  notifications: number;
  /** People waiting for an answer about your private album. */
  albumRequests: number;
  waves: number;
  messages: number;
}

export interface SignalEntry {
  at: string;
  isNew: boolean;
  user: UserCard;
}

export interface BlockedEntry {
  blockedAt: string;
  user: UserCard;
}

export type ReportReason = 'SPAM' | 'HARASSMENT' | 'INAPPROPRIATE_CONTENT' | 'FAKE_PROFILE' | 'UNDERAGE' | 'SCAM' | 'OTHER';

export type FeedScope = 'nearby' | 'following';

export interface MomentPhoto {
  url: string | null;
  width: number;
  height: number;
  tint: string | null;
}

export interface Moment {
  id: string;
  body: string;
  createdAt: string;
  photos: MomentPhoto[];
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  mine: boolean;
  author: UserCard;
}

export interface MomentComment {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  canDelete: boolean;
  author: UserCard;
}
