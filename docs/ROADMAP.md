# Roadmap

## Built

**Phase 1: foundation.** Monorepo, environment validation, PostgreSQL schema and migrations,
design tokens and the component library, navigation shell.

**Phase 2: accounts.** Registration, email verification, sign-in, rotating refresh tokens,
password reset and change, sign out everywhere, 18+ date of birth, onboarding (profile,
interests, photo, location), suspended-account screen, permanent deletion.

**Phase 3: discovery.** Explicit-permission location, grid snapping and distance buckets, the
Nearby grid (Nearby · Online · New · Following tabs, online strip, dense and roomy layouts),
filters (age, radius, online, interests, looking for, position, body type, identity,
orientation, relationship status, height, weight), Discover search.

**Phase 4: profiles and community.** Identity details and "looking for", photo albums (6),
follows with followers/following lists, waves, reciprocal profile visitors, Moments (nearby and
following feeds, up to 4 photos, likes, comments), notifications inbox and push.

**Phase 5: messaging.** Direct messages with a server-enforced "who can message me" policy and a daily cap on new chats,
conversations, text and photo messages, flash photos, typing, presence, read receipts
(mutual), idempotent retries, live updates over Socket.IO.

**Phase 6: safety.** Blocking, reporting (profiles, messages, moments) with an optional block,
auto-suspension on underage or repeated reports, moderator endpoints, privacy controls,
EXIF/GPS stripping, signed private media.

**Phase 7: polish and docs.** Brand assets (icon, adaptive icon, splash, notification icon),
screen-reader labels throughout, lint and type checks clean, documentation.

**Phase 8: private album and admin panel.** A private album of up to 12 always-blurred photos
per member, opened only with the owner's approval (request, approve/decline, revoke, share from a
chat), short-lived signed links and screenshot blocking. Message requests replaced by direct
messages. An in-app admin panel for the `ADMIN` role: report queue with evidence, member search,
the whole account (photos, private photos, chats), temporary or permanent suspension, bans,
media takedown, and an audit trail of every admin view and action.

## Next

| Priority | Item | Notes |
|---|---|---|
| High | iOS push | Firebase iOS SDK (FCM tokens) or a direct APNs sender |
| High | Image moderation | Automatic screening on upload: keep explicit images out of public surfaces (profile photos, moments) and hash-match known CSAM (e.g. PhotoDNA) on every upload, private ones included, with NCMEC reporting |
| High | Legal request tooling | Evidence preservation (hold an account's data when a report or a legal request needs it) and a TAKE IT DOWN Act removal-request form with a 48-hour clock |
| Medium | Admin web console | The admin panel runs in the app and on the web build already; a separate console could add roles (moderator vs. admin) and bulk actions |
| High | Redis-backed rate limits | Throttler storage in Redis, so limits hold across instances |
| Medium | Profile verification | Selfie check, which sets `verifiedAt` and powers "verified only" messaging |
| Medium | Voice messages, GIFs, message reactions | |
| Medium | Unsend and delete messages | |
| Medium | Groups and events | Local community groups, Pride events nearby |
| Medium | Live streaming and voice rooms | A large feature: needs a media provider (e.g. LiveKit) and dedicated moderation |
| Medium | Video and voice calls | Only inside accepted conversations |
| Low | Travel mode | Browse another city without moving your location |
| Low | Localisation | Bengali first, then others (`@nestjs/i18n` on the API, `expo-localization` in the app) |
| Ops | Orphaned-file sweep | Periodically reconcile storage keys with database rows |
| Ops | CI | Lint, types, unit and e2e tests on every push |

## Paid plans

Everything is free at launch. The server is ready for a "Nearwave Plus" plan without touching
feature code:

- `apps/api/src/entitlements/entitlements.service.ts` lists the premium-capable features and
  is the only place that decides access. Each feature is already checked there:

  | Feature | Checked in |
  |---|---|
  | `see_visitors` | `GET /me/visitors` |
  | `incognito` | turning off "Show me in Nearby" |
  | `advanced_filters` | the looking-for, position, body, identity, orientation, relationship, height and weight filters on Nearby |
  | `flash_photos` | sending a view-once photo |
  | `extra_photos` | album photos beyond the main one |

- A locked feature answers `403 premium_required` with `details.feature`. The app can open an
  upgrade sheet from that.
- `GET /me` returns `membership: { plan, allFeaturesFree, features }`, and the Me tab already
  shows the Plus card ("free at launch").

To launch a plan:

1. Add a `Subscription` model (user, product, store, status, expiry).
2. Use store billing: StoreKit 2 and Google Play Billing, directly or through a provider such as
   RevenueCat. Validate on the server from the stores' server-to-server notifications, never on
   the device's word.
3. Implement `EntitlementsService.plan()` and `has()` from the active subscription.
4. Set `ALL_FEATURES_FREE=false`.
5. Optional new paid features: boosts (appear first in Nearby for 30 minutes), more daily
   new chats, more private photos, read-receipts-only-for-you, travel mode, unsend. (The
   private album is already behind the `private_album` entitlement, free for now.)

Keep safety features free forever: blocking, reporting, the privacy toggles, pausing location
sharing (which also removes you from Nearby), and account deletion.
