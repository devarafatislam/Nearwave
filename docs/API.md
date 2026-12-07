# API

REST + JSON on port 3000, with Socket.IO on the same port. While `NODE_ENV` isn't `production`,
interactive OpenAPI docs are served at **`/docs`**.

- **Auth.** `Authorization: Bearer <access token>` on every route except those marked public.
  Access tokens last 15 minutes. `POST /auth/refresh` rotates the refresh token.
- **Access levels.** By default a route needs an active, verified, onboarded adult.
  *Onboarding* routes also accept accounts still verifying or onboarding. *Restricted* routes
  also accept suspended accounts. *Admin* routes need the `ADMIN` role.
- **Errors.** `{ statusCode, errorCode, message, details? }`. React to `errorCode`, never to
  `message`.
- **Pagination.** Feeds (messages, conversations, moments, comments, notifications) take
  `limit` and a `before` cursor (the last item's id, or a timestamp for conversations) and
  return `{ items, nextCursor }`. Nearby uses `limit` + `offset`.
- **Location never appears in responses.** People come with `distance: { km, label } | null`,
  already bucketed.

## Auth: `/auth`

| Method | Path | Access | Notes |
|---|---|---|---|
| POST | `/auth/register` | public | email, password, `acceptTerms: true`. 5/hour |
| POST | `/auth/login` | public | returns access + refresh tokens. Strict rate limit |
| POST | `/auth/refresh` | public | rotates. Reusing an old token revokes the family |
| POST | `/auth/logout` | public | revokes this refresh token |
| POST | `/auth/email/verify` | onboarding | 6-digit code |
| POST | `/auth/email/resend` | onboarding | |
| POST | `/auth/password/forgot` | public | always answers 202, so it can't be used to probe which emails exist |
| POST | `/auth/password/reset` | public | code + new password. Ends every session |
| POST | `/auth/logout-all` | signed in | |

## Account: `/me`

| Method | Path | Access | Notes |
|---|---|---|---|
| GET | `/me` | restricted | own account, profile, stats (with `privatePhotos`), membership (`allFeaturesFree`, unlocked features), `suspendedUntil` for a temporary suspension |
| POST | `/me/date-of-birth` | onboarding | once. Under 18 → account suspended (`underage`) |
| POST | `/me/onboarding/complete` | onboarding | |
| PATCH | `/me/password` | signed in | ends every session |
| DELETE | `/me` | restricted | password required. Permanent |
| PUT / DELETE | `/me/location` | onboarding | share one fix (snapped before storage) / stop sharing and delete it |
| GET / PATCH | `/me/privacy` | onboarding | discoverable, distance, online status, age, read receipts, visits, `whoCanMessage` (`EVERYONE`, `VERIFIED_ONLY`, `NOBODY`), radius, age range |
| GET | `/me/blocks` | | |
| GET / POST | `/me/notifications`, `/me/notifications/read` | | inbox, mark all read |
| GET | `/me/badges` | | `{ notifications, albumRequests, waves, messages }` |
| PUT / DELETE | `/me/devices`, `/me/devices/:token` | onboarding | push tokens |
| GET | `/me/waves`, `/me/visitors`, `/me/following`, `/me/followers` | | visitors need `shareVisits` on (reciprocal) |

## Profiles and photos

| Method | Path | Notes |
|---|---|---|
| GET | `/interests` | the interest catalogue (onboarding) |
| PUT | `/me/profile` | name, bio, pronouns, interests, identity details (onboarding) |
| POST | `/me/photo` | multipart `file`: the main photo (onboarding). Re-encoded, EXIF/GPS stripped |
| GET / POST | `/me/photos` | album (multipart `file`), up to 6 photos including the main one |
| DELETE | `/me/photos/:photoId` | |
| POST | `/me/photos/:photoId/main` | make it the main photo |
| GET | `/users/:id` | someone's profile, with `relationship.canMessage` and `privateAlbum: { count, access, previews }` (blurred previews only). Records a visit only when both sides share visits. 404 if blocked either way, or hidden from discovery and not already talking to you |

## Private album

Up to 12 photos per member that everyone else sees **blurred**: the API sends only a tiny blurred
preview (a 16 px data URI) until the owner grants access. With access, each photo comes with a
signed link that expires after **10 minutes**, so revoking access or blocking someone takes effect
within minutes. Uploads are re-encoded to WebP with all metadata (GPS included) removed.

| Method | Path | Notes |
|---|---|---|
| GET / POST | `/me/private-photos` | list / add one (multipart `file`). 30 uploads/hour. `409 photo_limit` past 12 |
| DELETE | `/me/private-photos/:photoId` | deletes the file too |
| PUT | `/me/private-photos/order` | `{ ids }`: every photo exactly once (`400 order_invalid`) |
| GET | `/me/private-album/viewers` | `{ requests, granted }`: who asked, and who can see the album |
| POST / DELETE | `/me/private-album/viewers/:userId` | approve a request (or share unasked) / decline or take access back (the other person isn't told) |
| GET | `/users/:id/private-album` | `{ count, access, photos }`. `url` is null unless `access` is `granted` |
| POST | `/users/:id/private-album/request` | ask the owner. Returns `{ access }`. `404 album_empty`; `403 album_request_cooldown` for 7 days after a decline. 30/hour |

## Discovery

| Method | Path | Notes |
|---|---|---|
| GET | `/nearby` | `radiusKm` (1, 5, 10, 25, 50), `sort` (`distance`, `active`, `new`), `ageMin`/`ageMax`, `online`, `recent`, `interest`, `following`, `q`, and the detail filters `lookingFor`, `position`, `bodyType`, `genderIdentity`, `orientation`, `relationship` (comma lists), `heightMin/Max`, `weightMin/Max`. Needs location sharing on (`409 location_required`) |
| GET | `/discover/search` | same filters plus a required `q` (name, bio, interests) |

## Social

| Method | Path | Notes |
|---|---|---|
| POST | `/users/:id/wave` | once per 24 h per person |
| PUT / DELETE | `/users/:id/follow` | |
| PUT / DELETE | `/users/:id/block` | blocking removes private album access both ways, waves, visits and follows |
| POST | `/users/:id/report` | reason + details, optional `messageId` or `momentId` (must belong to that user) |

## Messaging

Messages go straight through: there is no request step. Opening a chat creates the conversation
(it only appears in the list once a message is sent). Every rule is checked on the server:

- The recipient's policy, `whoCanMessage`: everyone, verified members only, or nobody
  (`messages_closed`, `verified_only`). Existing conversations keep working whatever the policy.
- A daily cap on **new** chats per member (`NEW_CHATS_PER_DAY`, `429 chat_limit`).
- No message or conversation between people who blocked each other (404).

| Method | Path | Notes |
|---|---|---|
| POST | `/users/:id/conversation` | opens (or returns) the conversation with that member: `{ conversationId }`. 30/min |
| GET | `/conversations`, `/conversations/:id` | members only (404 otherwise) |
| GET / POST | `/conversations/:id/messages` | text, `{ body, clientId }`. The `clientId` makes retries idempotent |
| POST | `/conversations/:id/images` | multipart `file`, `clientId`, `viewOnce` (flash photo) |
| POST | `/conversations/:id/messages/:messageId/open` | opens a flash photo **once**: returns the bytes (base64), then the file is deleted. `403 flash_own` for the sender, `410 flash_opened` afterwards |
| POST | `/conversations/:id/read` | read receipt (shown only when both share receipts) |

## Moments

| Method | Path | Notes |
|---|---|---|
| GET | `/moments?scope=nearby\|following` | `nearby`: within 50 km (needs location). `following`: you plus people you follow. `before`, `limit` ≤ 30 |
| POST | `/moments` | multipart `body` + up to 4 `photos`. 10/hour |
| GET / DELETE | `/moments/:id` | delete: author only |
| GET | `/users/:id/moments` | |
| PUT / DELETE | `/moments/:id/like` | |
| GET / POST | `/moments/:id/comments` | |
| DELETE | `/moments/:id/comments/:commentId` | the comment's author or the moment's author |

## Admin panel (`ADMIN` role only)

Admins can open any account, including private photos and chats, so **every read of a member's
private data and every action is written to the audit trail first** (`admin_audit_log`). Two things
stay out of reach even here: password hashes and exact coordinates. Each action needs a `reason`
(3–500 characters), stored in the audit trail.

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/stats` | members, new/active today, suspended, banned, open reports, private photos |
| GET | `/admin/users` | `q` (email, name or exact id), `status`, `before`, `limit` |
| GET | `/admin/users/:id` | the whole account: profile, photos, private photos, moments, privacy, location *freshness* (no coordinates), devices, sessions, reports, recent audit. Audited `VIEW_USER` |
| GET | `/admin/users/:id/conversations` | audited `VIEW_CONVERSATIONS` |
| GET | `/admin/conversations/:id/messages` | text and images (flash photos while still stored). Audited `VIEW_CONVERSATION` for both members |
| POST | `/admin/users/:id/suspend` | `{ reason, days? }`. With `days` (1–365) the account comes back by itself; without, until reinstated. Ends every session |
| POST | `/admin/users/:id/ban` | `{ reason }`. Permanent: sign-in refused (`account_banned`) |
| POST | `/admin/users/:id/reinstate` | `{ reason }` |
| DELETE | `/admin/users/:id/media/:kind/:mediaId` | `{ reason }`. `kind`: `profile-photo`, `photo`, `private-photo` or `moment` |
| GET | `/admin/audit` | `userId?`, `before`, `limit`: who viewed or did what, newest first |
| GET | `/admin/reports` | `status` (`OPEN`, `ACTIONED`, `DISMISSED`), with the reported message or moment as evidence |
| POST | `/admin/reports/:id/resolve` | `DISMISS`, `WARN`, `SUSPEND` (with optional `days`), `BAN` or `REINSTATE`, with a note |
| GET / DELETE | `/admin/moments/:id` | inspect / remove a reported moment |

## Other

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | public. Checks the database, and Redis when configured |
| GET | `/media/:bucket/:owner/:file?e=&s=` | public, local storage driver only. Valid only with an unexpired HMAC signature |

## Realtime (Socket.IO)

Connect with `auth: { token: <access token> }`. Events are hints; fetch the REST resource for
the full state.

| Server → client | Payload |
|---|---|
| `message:new` | `{ conversationId, message }` |
| `message:opened` | `{ conversationId, messageId, openedAt }`: a flash photo was opened |
| `conversation:read` | `{ conversationId, userId, readAt }` |
| `conversation:removed` | `{ conversationId }` |
| `album:request` | `{ fromUserId }`: someone asked to see your private photos |
| `album:access` | `{ ownerId, access }`: `granted`, or `none` when access was taken back |
| `typing` | `{ conversationId, userId, typing }` |
| `presence` | `{ userId, online, lastActiveAt }`: sent only to their conversation partners, and only if they show their online status |
| `notification:new` | `{ notification, unreadCount }` |
| `wave:new` | `{ fromUserId }` |
| `session:ended` | `{ reason }`: sign out locally |

| Client → server | Payload |
|---|---|
| `heartbeat` | none. Keeps you "online" while the app is in the foreground |
| `typing` | `{ conversationId, typing }`. Members only |
