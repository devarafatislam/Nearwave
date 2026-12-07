# Nearwave

**Your community, right around you.** Nearwave is a dark-first mobile app where people
meet the community nearby: a dense grid of who's around, a Moments feed, follows, waves,
profile visitors, real-time chat, and a private album of up to 12 always-blurred photos that
open only for the people you approve.

Privacy is part of the product, not a setting:

- Location is used only after the user explicitly allows it, only while the app is open.
- Coordinates are snapped to a ~110 m grid before they're stored, and other members only see
  rounded distances. Raw latitude/longitude never leaves the API.
- Private photos stay blurred for everyone until you approve them, and you can take access back.
- You choose who can message you (everyone, verified members or nobody); block and report are one tap away.
- Admins handle reports from an in-app admin panel (temporary or permanent suspension, bans,
  takedowns), and every admin view of an account is recorded in an audit trail.

```
apps/
  api/      NestJS 12 · PostgreSQL (cube + earthdistance) · Prisma 7 · Socket.IO · Redis (optional) · FCM · S3/R2
  mobile/   Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · TanStack Query · Zustand · Reanimated
docs/       architecture, design system, database, API, privacy, deployment and roadmap
docker-compose.yml   optional: the whole backend in containers, for a server
```

## Run locally (no Docker needed)

You need **Node 24+** and **PostgreSQL 15+** (the stock install already includes the `cube` and
`earthdistance` extensions). Redis is optional in development.

### 1. Database

Create a role and a database it owns (psql as a superuser):

```sql
CREATE ROLE nearwave LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE nearwave OWNER nearwave;
```

`cube` and `earthdistance` are trusted extensions, so the owner can install them: the first
migration does that. The API never needs a superuser.

### 2. API

```bash
cd apps/api
cp .env.example .env          # then set DATABASE_URL, JWT_SECRET and MEDIA_URL_SECRET
npm install                   # also generates the Prisma client
npm run db:migrate            # prisma migrate deploy
npm run build
npm run db:seed               # 36 interests
npm run db:seed -- --demo <latitude> <longitude>   # optional: 24 demo members around you
npm run start:dev             # http://localhost:3000 · API docs at /docs
```

Generate the two secrets with `openssl rand -base64 48`. Demo members sign in with
`demo01@nearwave.dev` … `demo24@nearwave.dev` and the password `NearwaveDemo1` (the demo flag is
refused in production). Verification codes are printed to the API log while `MAIL_DRIVER=log`.
To receive them by email, set `MAIL_DRIVER=smtp`, `SMTP_URL` and `MAIL_FROM` (`.env.example`
shows a Gmail example) and restart the API: its log then says `SMTP login OK`.

### 3. Mobile

```bash
cd apps/mobile
npm install
npx expo start
```

Press `w` for the browser, or scan the QR code with Expo Go. Leave `EXPO_PUBLIC_API_URL` empty in
development: the app then calls port 3000 on the computer running `expo start` (`localhost` in
the browser, the computer's Wi-Fi IP on a phone, which must be on the same network; allow Node
through the Windows firewall if the phone can't connect). Push notifications need a development
build (`npx expo run:android` or `eas build --profile development`); everything else works in
Expo Go and in the browser.

## Checks

| | Command (run inside the app folder) |
|---|---|
| API types · lint | `npm run typecheck` · `npm run lint` |
| API unit tests | `npm test` |
| API end-to-end tests | `npm run test:e2e`: needs a `nearwave_test` database and `apps/api/.env.test` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#tests)) |
| Mobile types · lint | `npm run typecheck` · `npx expo lint` |
| Mobile dependency check | `npx expo-doctor` |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): how the pieces fit, request lifecycle and realtime
- [Design system](docs/DESIGN_SYSTEM.md): brand, tokens, components and screens
- [Database](docs/DATABASE.md): schema, geo search and data lifecycle
- [API](docs/API.md): every endpoint and socket event
- [Privacy and safety](docs/PRIVACY.md): what is collected, what others can see, moderation
- [Deployment](docs/DEPLOYMENT.md): environment, production setup and tests
- [Roadmap](docs/ROADMAP.md): what's built, what's next, and how paid plans plug in

## Paid features

Everything is free at launch (`ALL_FEATURES_FREE=true`). Features that may later belong to a
paid plan (visitors, incognito, advanced filters, flash photos, extra photos) already pass
through one `EntitlementsService`, so introducing a plan is a change in one place. See the
[roadmap](docs/ROADMAP.md#paid-plans).
