# Database

PostgreSQL with Prisma 7 (`apps/api/prisma/schema.prisma`; the generated client lives in
`src/generated/prisma`). Ids are UUID v7, so they're time-ordered and double as pagination
cursors. Timestamps are `timestamptz(3)`. Tables and columns are snake_case.

## Geo search: cube + earthdistance, not PostGIS

The brief suggested PostGIS. Nearwave uses the `cube` and `earthdistance` contrib extensions
instead:

- They ship with every stock PostgreSQL (no extra packages on Windows, managed hosts or the
  official Docker image), and they're *trusted* extensions, so the database owner can install
  them without a superuser.
- Nearby search only needs "everyone within R km of me, ordered by distance". A GiST index on
  `ll_to_earth(latitude, longitude)` answers `earth_box(me, R) @> ll_to_earth(...)`, and
  `earth_distance` refines and orders the result. That's what PostGIS would do here, with less
  setup.

If polygons or geofencing are ever needed, PostGIS can be added alongside: the stored data
(snapped latitude/longitude) doesn't change.

## Models

| Area | Models | Notes |
|---|---|---|
| Accounts | `User`, `UserSession`, `RevokedSessionFamily`, `VerificationCode` | Email lower-cased and unique. Refresh tokens stored only as SHA-256 ids. Codes hashed, short-lived, single-use. `status` + `suspendedUntil`: a temporary suspension is lifted automatically on the member's next request after that time. |
| Profile | `UserProfile`, `UserPhoto`, `Interest`, `UserInterest` | Display name, bio, pronouns, optional identity details (gender identity, orientation, position, body type, relationship status, looking for, height, weight). Up to 6 photos, one main. |
| Location | `UserLocation` | One row per user: coordinates **already snapped to a ~110 m grid**, accuracy and time. No history is kept. Rows older than 14 days are ignored by search. |
| Privacy | `UserPrivacySettings`, `UserBlock` | Location sharing is **off by default**. Toggles for discoverability, distance, online status, age, read receipts, visits, and who can message (`whoCanMessage`, column `message_requests` kept from the first version). |
| Messaging | `Conversation`, `ConversationMember`, `Message`, `MessageAttachment` | One conversation per pair (`pairKey`), created when either member opens the chat; `startedById` counts new chats for the daily cap. Listed only once it has a message. `clientId` makes retried sends idempotent. Flash photos: `viewOnce` + `openedAt`. |
| Private album | `PrivatePhoto`, `PrivateAlbumAccess` | Up to 12 photos per member, each with a tiny blurred `preview` (data URI) that is all others see. Access per (owner, viewer): `PENDING`, `GRANTED` or `DECLINED` (with `respondedAt` for the 7-day cooldown). |
| Social | `Wave`, `ProfileVisit`, `Follow` | One wave and one visit row per pair, refreshed on repeat. |
| Moments | `Moment`, `MomentPhoto`, `MomentLike`, `MomentComment` | Up to 4 photos per moment. |
| Notifications | `Notification`, `DeviceToken` | In-app inbox and push tokens (dead tokens are pruned when FCM rejects them). |
| Safety | `UserReport`, `AdminAuditLog` | Reports: reason, details, optional message or moment reference, resolution by an admin. The audit log records every admin view of a member's data and every action, with a reason; it has no foreign keys, so it outlives deleted accounts. |

## Migrations

```bash
npm run db:migrate                          # apply: prisma migrate deploy
npm run db:migration:new > prisma/migrations/<timestamp>_<name>/migration.sql
                                            # write a new migration from schema changes (prisma migrate diff)
```

Migrations are plain SQL and committed. `migrate deploy` never needs a shadow database or a
superuser, so the same command runs locally, in CI and when the container starts.

- `20261206183312_init`: extensions, accounts, profiles, location (with the GiST index), privacy,
  requests, messaging, waves, visits, notifications, blocks, reports.
- `20261207020000_community`: profile details, photo albums, follows, moments (likes,
  comments), flash photos, new notification types.
- `20261207200000_private_album_direct_messages`: private album and access, admin audit log,
  temporary suspensions, direct messages. Pending message requests are turned into conversations
  (with their message) before the request table is dropped, so nothing anyone wrote is lost.

## Data lifecycle

- **Pausing location** (`DELETE /me/location`) deletes the location row: the user immediately
  disappears from Nearby and distances.
- **Blocking** removes waves, visits and follows between the two people and hides each from the
  other everywhere (search, profiles, moments, comments, chats).
- **Deleting the account** removes the user row (everything else cascades) and then deletes their
  stored files: profile photos, album photos, chat attachments and moment photos.
- **Flash photos**: the file is deleted the moment it's opened. The message row stays, with no
  attachment.
- **Sessions**: expired session families and revocation markers are pruned as tokens rotate.

## Seed data

```bash
npm run build
npm run db:seed                                  # interests (safe anywhere)
npm run db:seed -- --demo <latitude> <longitude> # + 24 demo members, follows, 12 moments, likes, comments
```

Demo members are placed around the given point (snapped to the grid like real users) and use
generated abstract photos. Re-running the demo seed replaces them. It's refused when
`NODE_ENV=production`.
