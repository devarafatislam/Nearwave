# Privacy and safety

Nearwave is for LGBTQ+ adults, and for many of them being identifiable is a real risk. The rules
below are enforced by the API: the app only displays what the server already decided.

## What is collected, and why

| Data | Why | Kept |
|---|---|---|
| Email, password hash | Sign-in, account recovery | Until the account is deleted |
| Date of birth | 18+ only. Only the age is shown, and it can be hidden | Until deletion. Can't be changed by the user |
| Profile: name, photos, bio, pronouns, interests, optional identity details | Shown to other members | Until removed or the account is deleted |
| Location, snapped to ~110 m | Nearby and distances | One current row only, no history. Deleted when sharing is paused |
| Messages, waves, visits, follows, moments | The features themselves | Until deleted, blocked or the account is deleted |
| Private photos and who may see them | The private album | Until removed, or the account is deleted |
| Admin audit trail (who viewed or acted on an account, and why) | Accountability for staff access | Kept after the account is deleted (it holds ids, not content) |
| Device push token | Notifications | Until sign-out, or until the push service rejects it |

Nothing is sold, and there are no third-party analytics or ad SDKs in the app.

## Location

- **Explicit permission only.** The app asks for *while-in-use* location after the user taps
  "Turn on location" on a screen that explains why. Background location is disabled in the app
  config on both platforms (`isIosBackgroundLocationEnabled`/`isAndroidBackgroundLocationEnabled: false`).
- **Opt-in on the server too.** `locationSharing` defaults to `false`. Nearby answers
  `409 location_required` until the user turns it on.
- **Snapped before storage.** Coordinates are rounded to a 0.001° grid (~110 m) before they're
  saved, so the exact position is never in the database. Fixes with an accuracy worse than 2 km
  are rejected.
- **Bucketed before display.** Other members see "< 1 km", whole kilometres up to 10 km, then
  steps of 5 km. Together with the grid, this stops trilateration (moving a fake position
  around and intersecting exact distances).
- **Never in a response.** No endpoint returns anyone's latitude or longitude, including your
  own. Distances are computed in SQL, and only the bucket leaves the API.
- **Stale locations expire.** Positions older than 14 days are ignored by every search.
- **Control.** Users can hide their distance, hide themselves from Nearby (incognito), or pause
  sharing, which deletes the stored location.

## What other members can see

Only `UserPresenter` builds what one member sees of another, and it applies their settings:

- Age only if `showAge`. Distance only if `showDistance` and both have a current location.
- Online status and "last active" (rounded down to 5 minutes) only if `showOnlineStatus`.
- Read receipts only when **both** people share them. Visitors are reciprocal too: if you don't
  share your visits, you're not recorded, and you can't see who visited you.
- Never: email, date of birth, exact location, account status, other people's blocks or
  reports.

## Photos

- Every upload is decoded and re-encoded by sharp: EXIF, GPS and other metadata are stripped,
  and the size is capped.
- Storage is private. Every photo URL is signed and expires; storage keys are validated against
  a strict pattern before any read or delete.
- Deleting a photo, a moment or the account deletes the files, not just the database rows.

### Flash photos

A flash photo is a chat photo the recipient can open **once**:

- It never gets a URL. Opening calls `POST …/messages/:id/open`. The server reads the file,
  atomically marks the message opened (so two simultaneous opens can't both succeed), deletes
  the file and returns the bytes once. A second open gets `410 Gone`.
- The app shows it for 10 seconds from memory, with image caching off and screen capture
  blocked where the OS allows it (`expo-screen-capture`).
- The sender sees "Opened" only when both people share read receipts.

**Trade-off:** once a flash photo is opened, it no longer exists anywhere, so a moderator can't
review it later. The recipient can still report the message and the sender. Image review for
moderators is on the [roadmap](ROADMAP.md).

## Messaging

Messages go straight through, without a request step, like other community apps. Each member
still decides who may start a chat with them (`whoCanMessage`: everyone, verified members only, or
nobody), and a daily cap on new chats slows down spam. The server enforces every rule: sending
to a conversation you're not a member of returns 404, and people who blocked each other can't
reach each other at all, whatever the app does.

## Private album

Every member can keep up to 12 private photos. Everyone else sees them **blurred**, always:

- **Nothing to unblur.** Without access, the API sends only a 16-pixel blurred preview, never a
  link to the photo. There is no client-side blur that a modified app could switch off.
- **Owner's consent.** Others can ask to see the album; only the owner's approval grants access,
  and they can take it back at any time (the other person isn't told). After a decline the same
  person can ask again only after 7 days.
- **Short-lived links.** With access, every photo link is signed and expires after 10 minutes,
  so revoking access or blocking someone takes effect within minutes.
- **No screenshots where the phone allows it.** The full-screen viewer blocks screenshots and
  screen recording on Android and screen recording on iOS; photos are cached in memory only.
- **Same processing as every upload.** Re-encoded to WebP, all metadata (GPS included) removed.
- **Blocking** removes album access in both directions.

## Content rules and law (United States)

Adult (18+) content between consenting adults may be kept in private albums. These are never
allowed and are removed, with the account banned:

- Anything involving a minor. US providers must report apparent child sexual abuse material to
  **NCMEC's CyberTipline** (18 U.S.C. § 2258A) and preserve it as the law requires; deleting it
  is not enough.
- Intimate images shared without the pictured person's consent. Under the **TAKE IT DOWN Act**
  a valid removal request must be honoured within **48 hours**.

The app stores (Apple App Store 1.1.4/1.2, Google Play's sexual content and UGC policies) don't
allow explicit content to be *shown* in an app, whatever the country. Public surfaces (profile
photos, moments) must stay non-explicit; the private album is shown only to people the owner
approved, and reports let anyone flag a photo for review.

## Safety tools

- **Block.** It's instant and mutual-invisible. It removes private album access both ways,
  waves, visits and follows, and hides both people from each other everywhere. The conversation
  disappears from both lists.
- **Report.** You can report a profile, a message or a moment for spam, harassment,
  inappropriate content, a fake profile, someone underage, a scam, or another reason. A report
  can be paired with a block in one step.
- **Automatic escalation.** An underage report, or reports from 5 different people within a
  day, suspends the account until a moderator reviews it.
- **Moderation.** Admins work from the report queue, which shows the reported message or moment
  as evidence. They can dismiss, record a warning, suspend for a number of days (the account comes
  back by itself) or until reinstated, ban for good, or remove a single photo or moment.
  Suspending and banning end every session immediately.
- **Admin access to accounts.** To handle reports and legal requests, admins can open a member's
  whole account: profile, photos, private photos and chats. Every such view and every action is
  written to an **audit trail** with the admin's id and a reason, before the data is shown.
  Admins never see passwords or exact locations. **This access must be disclosed in the privacy
  policy** shown to members.
- **Rate limits** on sign-in, registration, new chats, album requests, waves, uploads, moments and reports.

## Age

Nearwave is 18+. The date of birth is asked once, can't be changed by the user, and under-18s
are suspended immediately and signed out. Discovery checks the age again in SQL as a second line
of defence. Document-based age verification is planned (`AgeVerification.DOCUMENT_VERIFIED`).

## Account deletion

Settings → Account → Delete, confirmed with the password (so a borrowed, unlocked phone can't
do it). It works for suspended accounts too. It removes the user and everything that belongs
to them, ends every session, then deletes their files.

Reports made *against* the user are deleted with them. Moderators should act on open
investigations quickly, or a future version can keep a minimal, access-restricted record (a
hash of the email and the report outcome) to stop banned users from returning.

## Secrets

All secrets come from environment variables, validated at startup (`src/config/env.ts`). None
are in the code. Production refuses the development-only drivers (local storage, logged email).
Refresh tokens and verification codes are stored only as hashes.
