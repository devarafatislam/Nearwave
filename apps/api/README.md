# Nearwave API

NestJS 12 (ESM) · PostgreSQL with `cube` + `earthdistance` · Prisma 7 · Socket.IO · optional
Redis · FCM · S3/R2 (or local disk in development).

```bash
cp .env.example .env     # set DATABASE_URL, JWT_SECRET, MEDIA_URL_SECRET
npm install              # also runs prisma generate
npm run db:migrate       # prisma migrate deploy
npm run build
npm run db:seed          # interests; add `-- --demo <lat> <lng>` for 24 demo members
npm run start:dev        # http://localhost:3000 · OpenAPI docs at /docs
```

| Script | |
|---|---|
| `start:dev` / `start:prod` | watch mode / run `dist/main.js` |
| `build` | compile to `dist/` |
| `typecheck` · `lint` | `tsc --noEmit` · oxlint (type-aware) |
| `test` · `test:e2e` | Vitest unit tests · end-to-end suites against `nearwave_test` (`.env.test`) |
| `db:migrate` | apply migrations (`prisma migrate deploy`) |
| `db:migration:new` | print the SQL for schema changes (`prisma migrate diff`) |
| `db:generate` | regenerate the Prisma client (`src/generated/prisma`) |
| `db:seed` | seed data (after `build`) |

Code map: `src/<feature>/` holds a controller (HTTP shape), a service (rules) and, where SQL
matters, a repository. `src/common/geo.ts` has the location-privacy primitives (grid snapping,
distance buckets). `src/entitlements/` is the single switch for future paid features.

More in the repository docs: [architecture](../../docs/ARCHITECTURE.md),
[API reference](../../docs/API.md), [database](../../docs/DATABASE.md),
[privacy](../../docs/PRIVACY.md) and [deployment](../../docs/DEPLOYMENT.md).
