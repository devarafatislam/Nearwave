# Deployment

## Environment (`apps/api/.env`)

Every variable is validated at startup. A missing or malformed value stops the process with a
readable list of problems. Copy `.env.example` and fill it in.

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | | `development` · `test` · `production` |
| `PORT` | | default 3000 |
| `PUBLIC_BASE_URL` | prod | public origin of the API, used for local-driver media links |
| `CORS_ORIGINS` | web build in prod | browser origins allowed to call the API, comma-separated (e.g. `https://app.nearwave.app`). Phones don't need it. Outside production every origin is allowed |
| `DATABASE_URL` | ✓ | PostgreSQL connection string |
| `REDIS_URL` | multi-instance | presence and Socket.IO fan-out across instances. Empty = in-memory |
| `JWT_SECRET` | ✓ | ≥ 32 chars: `openssl rand -base64 48` |
| `ACCESS_TOKEN_TTL` / `REFRESH_TOKEN_TTL` | | default `15m` / `30d` |
| `TERMS_VERSION` | | stored with each account's acceptance |
| `STORAGE_DRIVER` | | `local` (development only) or `s3` (required in production) |
| `STORAGE_LOCAL_DIR` | | default `storage` |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | with `s3` | For Cloudflare R2: `S3_REGION=auto`, `S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com` |
| `MEDIA_URL_SECRET` | ✓ | ≥ 32 chars. Signs local-driver media URLs |
| `MAIL_DRIVER` | | `log` (development only: codes go to the log) or `smtp` (required in production) |
| `SMTP_URL`, `MAIL_FROM` | with `smtp` | e.g. `smtps://user:pass@smtp.example.com:465` |
| `FCM_SERVICE_ACCOUNT_B64` | for push | base64 of the Firebase service-account JSON. Empty disables push |
| `THROTTLE_LIMIT` | | global requests/minute per client (default 120) |
| `NEW_CHATS_PER_DAY` | | new conversations a member may start per 24 h (default 50). Existing chats are never limited |
| `ALL_FEATURES_FREE` | | default `true`. Set `false` only once paid plans exist |

Keep `.env` out of version control (it's ignored). In production, set these in your host's
secret manager rather than a file.

## Production checklist

1. **PostgreSQL 15+.** Create a role that owns the database. Migrations run with
   `prisma migrate deploy` and install `cube` and `earthdistance`, which are trusted, so no
   superuser is needed. Turn on automated backups.
2. **Object storage (S3 or R2).** Use a private bucket: no public access, no listing. The API
   reads through signed URLs (private album photos: 10-minute links). **Cloudflare R2** is the
   recommended provider (no egress fees). Setup:
   1. Cloudflare dashboard → R2 → *Create bucket* (e.g. `nearwave-media`). Leave public access
      **off**; don't connect a custom domain to it.
   2. R2 → *Manage API tokens* → *Create API token* with **Object Read & Write**, limited to that
      bucket. Copy the Access Key ID and Secret Access Key (shown once).
   3. In `apps/api/.env`: `STORAGE_DRIVER=s3`, `S3_BUCKET=nearwave-media`, `S3_REGION=auto`,
      `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`, `S3_ACCESS_KEY_ID=…`,
      `S3_SECRET_ACCESS_KEY=…`, then restart the API.
   4. Files already on the local driver are not copied. In development, re-run the demo seed
      after switching; in production, switch before launch.
   5. Before storing adult content, get **written confirmation** from Cloudflare that your use
      fits their terms, and keep the copy. Their terms forbid unlawful content; explicit images
      of consenting adults aren't named, but the decision is theirs.

   Recommended bucket rules:
   - versioning off, or expire noncurrent versions after 1 day, so deleted photos (flash photos
     especially) really disappear;
   - abort incomplete multipart uploads after 1 day.

   Files are deleted one by one as their rows go. On S3/R2, prefix deletes are a no-op, so every
   key the database knows is deleted individually. A failed delete is logged
   (`Could not delete …`) and can be retried by hand.
3. **Email.** Use an SMTP provider with SPF/DKIM on the `MAIL_FROM` domain.
4. **Redis.** Needed as soon as you run more than one API instance.
5. **Push.** Create a Firebase project. Put the service-account JSON (base64) in
   `FCM_SERVICE_ACCOUNT_B64`. Add `google-services.json` to the mobile app
   (`android.googleServicesFile` in `app.json`) for Android builds. iOS devices register APNs
   tokens, so iOS delivery needs either the Firebase iOS SDK or a direct APNs sender (see the
   roadmap). Until then, iOS users get in-app notifications only.
6. **TLS** in front of the API (a load balancer or reverse proxy), with WebSocket upgrades
   allowed on the same host.
7. **Admin.** Promote an admin in SQL: `UPDATE users SET role = 'ADMIN' WHERE email = '…';`
   The account then sees *Admin panel* on the Me tab (sign out and in, or pull to refresh).
   Admins can open any member's photos, private photos and chats; every view and action is
   audited. Keep the list short, and say in the privacy policy that staff can access accounts
   to handle reports and legal requests.
8. **Legal (United States).** Register with NCMEC's CyberTipline before launch (reporting
   apparent CSAM is mandatory for US providers), publish a contact for removal requests and
   answer valid TAKE IT DOWN Act requests within 48 hours, and keep App Store / Google Play
   builds free of explicit content in public surfaces.

## Containers (optional)

`docker-compose.yml` at the repository root runs PostgreSQL 17, Redis and the API:

```bash
POSTGRES_PASSWORD=… docker compose up -d --build
```

The API image (`apps/api/Dockerfile`) is multi-stage, runs as the non-root `node` user, and
applies migrations on start (`prisma migrate deploy && node dist/main.js`). It reads
`apps/api/.env`. Compose overrides `DATABASE_URL` and `REDIS_URL` to point at its own services.

Local development doesn't need Docker. See the root README.

## Without containers

```bash
cd apps/api
npm ci
npm run build
npm run db:migrate
npm run db:seed          # interests
NODE_ENV=production node dist/main.js
```

Run it under a process manager (systemd, PM2) behind TLS.

## Mobile builds (EAS)

```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest build:configure          # once: links the project and writes eas.json
npx expo install expo-dev-client            # once, for development builds
npx eas-cli@latest build --profile development --platform android   # dev build: push and every native module
npx eas-cli@latest build --profile production --platform all
```

Without EAS, `npx expo run:android` builds and installs a development build locally (it needs
Android Studio's SDK).

Set `EXPO_PUBLIC_API_URL` to the production API origin for production builds (an EAS
environment variable or `eas.json` `env`). `ios/` and `android/` are generated from `app.json`
(Continuous Native Generation): don't edit them by hand.

Before store submission: replace the bundle identifiers if needed (`app.nearwave.mobile`), add
the privacy policy and terms URLs, and fill in the App Store privacy labels and Google Play data
safety form from [PRIVACY.md](PRIVACY.md). Both stores require an in-app account deletion,
which Nearwave has, and user blocking and reporting for social apps, which it also has.

## Tests

The end-to-end suites run the real API against a real PostgreSQL database, sequentially.

```sql
CREATE DATABASE nearwave_test OWNER nearwave;
```

Create `apps/api/.env.test` (ignored by git). It's the same keys as `.env`, with:

```
NODE_ENV=test
PORT=3999
DATABASE_URL=postgresql://nearwave:<password>@localhost:5432/nearwave_test
STORAGE_LOCAL_DIR=storage-test
MAIL_DRIVER=log
REDIS_URL=
```

Then:

```bash
cd apps/api
DATABASE_URL=<the test url> npx prisma migrate deploy    # once, and after new migrations
npm test            # unit tests
npm run test:e2e    # 53 end-to-end tests: auth, onboarding, discovery, privacy, direct chat,
                    # flash photos, moments, follows, albums, private album, admin panel,
                    # suspensions, moderation, account deletion
```

The suites clean their own tables. Files they upload go to `storage-test/`, which can be deleted
at any time.
