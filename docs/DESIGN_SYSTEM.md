# Design system

**Direction: "night-time city."** A deep ink canvas, warm ivory type, photos edge to edge, and
one signature gradient that marks the brand and every primary action. It's a dense, photo-first
community app, but the identity is Nearwave's own: its own mark, name, palette and type.

All values live in `apps/mobile/src/theme/tokens.ts`. Components never hard-code colours or sizes.

## Brand

- **Mark.** A dot (you) with two arcs radiating out: your presence reaching the people around
  you (`components/ui/BrandMark.tsx`). The app icon is the white mark on the gradient. The
  splash is the gradient mark on ink.
- **Wordmark.** The mark plus "nearwave" in lowercase Instrument Serif (`Wordmark.tsx`). It sits
  at the top of the main tabs.
- **Signature gradient.** Ember `#FF7A45` → rose `#FF3D7F` → violet `#8B5CFF`, always at 135°.
  It's used for primary buttons, the active tab pill, the send button, the brand and flash-photo
  progress, and nowhere decorative.
- **Pride accent.** A six-colour stripe (`gradients.pride`), used only as a thin accent (welcome
  screen, the community promise), never as a background.
- **Mint `#3DF5A8` means one thing:** someone is online right now.

## Colour

| Role | Token | Value |
|---|---|---|
| Canvas | `colors.background` | `#07070B` |
| Raised canvas / surfaces | `backgroundRaised`, `surface`, `surfaceRaised`, `surfaceHigh` | `#0C0C12` → `#1E1E29` |
| Text | `text`, `textSecondary`, `textMuted`, `textFaint` | ivory `#F5F2EC` → smoke `#5E5C6B` |
| Accent | `accent` (+ `accentSoft`, `accentBorder`) | rose `#FF3D7F` |
| Online | `online` | mint `#3DF5A8` |
| Verified | `verified` | sky `#5AB8FF` |
| Warning / danger | `warning`, `danger` | amber `#FFC85C`, red `#FF4D5E` |
| Lines | `border`, `borderStrong`, `divider` | white at 7%, 14%, 5% |

Body text on the canvas is ivory on near-black (contrast well above 7:1). Muted text (`fog`) is
reserved for secondary information and stays above 4.5:1 on `surface`.

## Type

Two families, loaded with `expo-font`:

- **Instrument Serif** for display: `hero` 52, `display` 38, `title` 30. Italic is for emphasis
  in headlines ("right around you.").
- **Inter Tight** for everything else: `heading` 20, `subheading` 16, `body` 15, `callout` 14,
  `caption` 12, `overline` 11 uppercase with tracking, `button` 16.

`<Text variant tone>` is the only way text is rendered. Tones are `default`, `secondary`,
`muted`, `faint`, `accent`, `online`, `danger`, `onAccent`. Font scaling is capped per component
(`maxFontSizeMultiplier`) where a layout would break, never disabled.

## Space, shape, motion

- Spacing scale: 2 · 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48. Screens use 20 (`xl`) side padding.
- Radii: 8 · 12 · 16 · 22 · pill. Photo tiles use 16, sheets 22.
- Motion: 160 / 240 / 380 ms, plus two springs (`spring` for presses, `springSoft` for sheets).
  Animations follow the system Reduce Motion setting (Reanimated's default), and the welcome
  mosaic stops drifting entirely.
- Touch targets are at least 44 pt (`MIN_TOUCH`). Small icons get `HIT_SLOP`.

## Components (`src/components/ui`)

| Component | Use |
|---|---|
| `Screen`, `Header` | Safe-area page shell with optional scroll, keyboard avoidance and sticky footer |
| `Text` | All typography (variants and tones above) |
| `Button` | `primary` (gradient), `secondary`, `ghost`, `danger`; sizes `lg`/`md`/`sm`; loading state |
| `IconButton` | Round icon actions: `solid`, `glass` (over photos), `plain`; optional badge |
| `PressableScale` | Base touchable with a spring press-scale |
| `Input` | Labelled field with hint, error, password reveal |
| `Chip`, `Segmented`, `TopTabs`, `Toggle` | Filters, tabs, switches |
| `ListGroup`, `ListRow` | Settings-style grouped rows |
| `Sheet` | Bottom sheet with drag-to-dismiss and keyboard lift |
| `Dialog` (`confirm()`) | Promise-based confirmation |
| `Toast` (`toast.success/error`) | Transient feedback |
| `Avatar`, `StatusDot`, `VerifiedBadge` | People |
| `EmptyState`, `Skeleton`, `Banner` | Empty, loading and notice states |
| `BrandMark`, `Wordmark` | Brand |

Feature components build on these: `people/ProfileCard` and `PeopleGrid` (dense three-column
photo grid, or a roomier two-column one), `moments/MomentCard`, `profile/PhotoCarousel`,
`IdentityChips`, `StatsRow`, `AlbumEditor`, `chat/MessageBubble`, `FlashViewer`, `nav/TabBar`
(five tabs with a gradient pill on the active one) and `safety/SafetySheet` (block, report).

## Screens

- **Nearby (home).** Wordmark header. Top tabs: Nearby · Online · New · Following. Filter chips,
  a strip of who's online, then the photo grid. Each tile shows name, age, online dot and a
  rounded distance.
- **Moments.** Feed of photos and text from people nearby or people you follow, with likes and
  comments.
- **Discover.** Search by name, browse by interest, sort by newest, most active or closest.
- **Messages.** Conversations. Messages go straight through; there is no requests inbox.
- **Me.** Cover photo, stats (followers, following, moments), shortcuts (private photos with a
  badge for new requests, waves, visitors, post a moment), the Nearwave Plus card ("free at launch"), quick privacy toggles
  and settings.
- **Profile.** Full-bleed photo carousel, identity chips (pronouns, orientation, looking for,
  body, height), the private album (always-blurred tiles with a lock until the owner approves,
  then real thumbnails and a full-screen viewer), interests, moments, and actions: wave, follow,
  message.
- **Chat.** Bubbles grouped by sender and time, read receipts when both sides share them, photos
  and view-once flash photos.

## Accessibility

Every interactive element has a role and label. Steppers are `adjustable` with
increment/decrement actions. Decorative layers (the welcome mosaic, gradients) are hidden from
screen readers. Colour is never the only signal: online also reads "Online now", and errors
come with text.
