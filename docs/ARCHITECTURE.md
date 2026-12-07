# Architecture

Two apps in one repository: a NestJS API that owns every rule, and an Expo app that presents
it. The phone is never trusted to enforce anything: who can message whom, who can see whom,
what's free and what isn't are all decided on the server.

```
┌──────────────────────── apps/mobile (Expo) ────────────────────────┐
│ Expo Router screens → TanStack Query hooks → fetch (JWT) ──────────┼──► REST  /…
│ Zustand: session, filters, toasts       Socket.IO client ──────────┼──► WS    (same port)
└────────────────────────────────────────────────────────────────────┘
┌──────────────────────── apps/api (NestJS) ─────────────────────────┐
│ Global guards: Authentication → AccountState (access level) → Throttler
│ Zod validation on every body / param / query                       │
│ Modules: auth · users · profiles · locations · discovery · social  │
│          messaging · moments · notifications · privacy · moderation│
│          uploads (sharp) · realtime (Socket.IO) · entitlements     │
└───────┬───────────────┬───────────────┬───────────────┬────────────┘
   PostgreSQL       Redis (optional)   S3 / R2 / disk      FCM
   (Prisma 7)       presence, WS fan-out  private media    push
```

## API

**Framework.** NestJS 12, ESM, strict TypeScript. Each feature is a module with a controller
(HTTP shape only), a service (rules) and, where SQL matters, a repository.

**Request lifecycle.**

1. `AuthenticationModule` (`@nestjs/authentication`) verifies the 15-minute access token. Routes
   marked `@Public()` skip it.
2. `AccountStateGuard` checks the account's access level. By default a route needs an active,
   email-verified, fully onboarded adult. `@AllowIncomplete()` lets onboarding screens through,
   `@AllowRestricted()` lets suspended accounts read and delete their own data, and
   `@AdminOnly()` needs the `ADMIN` role.
3. The throttler applies the global limit (`THROTTLE_LIMIT`/min) plus stricter per-route limits
   (sign-in, registration, new chats, album requests, uploads, reports).
4. Zod schemas validate input (`@Body({ schema })`, `@Param('id', { schema })`, `@Query({ schema })`).
   JSON bodies use strict schemas, so unknown fields are rejected rather than ignored.
5. Errors leave as `{ statusCode, errorCode, message, details? }`, where `errorCode` is stable
   (`location_required`, `messages_closed`, `album_request_cooldown`, `premium_required`, …) so the app can react to it.

**Sessions.** Short access tokens plus rotating refresh tokens (30 days). Only SHA-256 ids of
refresh tokens are stored (`user_sessions`). Reusing a rotated token revokes its whole family,
and changing the password or deleting the account ends every session and pushes
`session:ended` to open sockets.

**Presentation boundary.** `UserPresenter` is the only code that turns a user row into what
someone else sees. It applies the target's privacy settings (age, distance, online status) and
the distance buckets, and signs photo URLs. Nothing else returns user data to other users, which
is why raw coordinates or emails can't leak through a forgotten field.

**Media.** Uploads are decoded and re-encoded by sharp (WebP, size-capped, EXIF and GPS
stripped) before storage. Objects are private, and every read is a signed URL that expires
(aligned to day boundaries so caches stay warm). Storage keys are validated against one strict
pattern before any read or delete. Flash photos are never given a URL at all (see
[PRIVACY.md](PRIVACY.md#flash-photos)).

**Realtime.** Socket.IO on the API port, authenticated with the same access token. Each user
joins a private room. With `REDIS_URL`, presence and event fan-out work across several API
instances (Redis adapter); without it they're kept in memory, which suits one instance.
Events are hints to refresh: the REST API stays the source of truth.

**Entitlements.** `EntitlementsService.require(userId, feature)` guards every feature that
could become paid. Today `ALL_FEATURES_FREE=true` unlocks all of them.

## Mobile

**Routing.** Expo Router with typed routes, under `src/app`:

| Group | Screens |
|---|---|
| `(auth)` | welcome, register, login, forgot-password |
| `(onboarding)` | verify-email, birthday, profile-setup, photo, location |
| `(app)/(tabs)` | Nearby, Moments, Discover, Messages, Me |
| `(app)` | user profile (with the private album section), chat, private album and its requests & access, waves, visitors, notifications, filters, followers/following, moment detail and composer, report, settings (edit profile, account, privacy, location, safety, blocked) |
| `(app)/admin` | admin panel, `ADMIN` role only: dashboard, report queue, member search, member detail (account, photos, private photos, moments, reports, suspend/ban/reinstate, media removal), a member's chats and messages, audit trail |
| root | `index` (redirects by session state), `suspended` |

The root layout reads the session and onboarding state and sends the user to the right group,
so a half-onboarded account can't open the main app.

**Data.** TanStack Query owns server state. Query keys live in `src/api/hooks.ts`. Infinite
queries page with keyset cursors (`before`). Likes, follows and sent messages update the cache
optimistically and roll back on error. Socket events (`src/api/realtime.ts`) patch or
invalidate the matching caches, so lists stay live without polling.

**Local state.** Zustand stores hold the session (tokens in SecureStore on phones; `localStorage`
on web), Nearby filters and toasts.

**Location.** `expo-location` while-in-use permission only, requested when the user taps a button
on an explained screen. With sharing on, the app sends a fix when it opens or returns to the
foreground and every 5 minutes while it stays open (at most once a minute), never in the
background (`src/features/location.ts`).

**Push.** FCM (Android) and APNs device tokens are registered with `PUT /me/devices`. A tap opens
the chat, profile, moment or private album request it's about.

**Web.** The same code runs in the browser (`expo start --web`). The differences are isolated:
`features/push.web.ts` replaces push with no-ops (the socket and the inbox cover it),
`stores/auth.ts` keeps tokens in `localStorage`, uploads read the picked image's bytes
(`appendImage`), and gradient or blur layers under icons use `behindContent`, because a browser
paints absolutely positioned layers above in-flow SVG icons. The API allows browser origins
through CORS (`CORS_ORIGINS` in production).

## Repository layout

```
apps/api/
  prisma/              schema.prisma, migrations/
  src/<module>/        controller · service · (repository)
  src/common/          geo (grid + distance buckets), age, errors, shared enums
  src/seed/            interests + optional demo community
  test/                end-to-end suites (supertest, real PostgreSQL)
apps/mobile/
  src/app/             screens (Expo Router)
  src/api/             client, query hooks, realtime, caches
  src/components/      ui (design system), people, chat, moments, profile, forms, safety, nav
  src/stores/          Zustand stores
  src/theme/tokens.ts  colours, type, spacing, radii, motion
  src/lib/             formatting, images, profile detail labels
```
