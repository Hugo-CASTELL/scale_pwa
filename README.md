# scale_pwa

## Run

### Development: `./dev.sh`
Starts PostgreSQL in Docker (`postgres/compose.yaml`), syncs the schema (`prisma db update`), then runs the backend (`tsx watch`) and frontend (Vite) on your machine with hot reload.

- Frontend: http://localhost:5173 (calls to `/api/*` are proxied to the backend)
- Backend: http://localhost:3000
- `Ctrl+C` stops the backend and frontend. Postgres keeps running; use `./dev.sh --stop-db` to stop it too.

### Production (Docker Compose): `./prod.sh`
Builds and runs the whole stack from `compose.prod.yaml`: Postgres, the compiled backend, and the built PWA served by nginx, which proxies `/api/*` to the backend.

- App: http://localhost:8080 (port set by `APP_PORT` in `.env.prod`)
- `./prod.sh logs`: follow the logs · `./prod.sh down`: stop · `./prod.sh reset`: stop and delete the prod database volume

Settings live in `.env.prod`, created from `.env.prod.example` on first run. The prod database is separate from the dev one.

### Cloudflare Tunnel (public access)
The app is published through a [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/): the `cloudflared` service connects out to Cloudflare, so no port is opened on the server or the router. Cloudflare serves HTTPS; inside Docker, traffic stays on this machine in plain HTTP.

1. In Cloudflare Zero Trust → Networks → Tunnels, create a tunnel and copy its token into `TUNNEL_TOKEN` in `.env.prod`. `./prod.sh` then starts `cloudflared` too.
2. Add a public hostname to the tunnel, with the service `http://frontend:80`.
3. For that zone, turn off Rocket Loader and Email Address Obfuscation: they rewrite the app's HTML and JS. Don't add a "Cache Everything" rule: `/api` and `index.html` must not be cached. HSTS and "Always Use HTTPS" can be turned on.

Keep `COOKIE_SECURE=true`: the browser sees HTTPS. nginx takes the visitor's address from `CF-Connecting-IP`, for the sign-in rate limits; that's why its port is bound to `127.0.0.1` only.

### Backups
The `backup` service dumps the database every day at 03:00 UTC into `BACKUP_DIR` (`./backups` by default), and deletes dumps older than `BACKUP_KEEP_DAYS` (14). The USDA tables are dumped empty: `usda-sync` imports them again after a restore.

- `./prod.sh backup`: make a dump now.
- `./prod.sh restore backups/scale-<date>.dump`: replace the database with a dump (asks first).

The dumps contain users' health data, and they're only on this server. Copy them elsewhere encrypted, e.g. with `age` or an rclone `crypt` remote, and test a restore from time to time.

## Database migrations

The schema is `backend/src/prisma/contract.prisma`. Changes reach the databases through migrations (`backend/migrations/`), the same ones in dev and prod: `./dev.sh` and the prod backend run `prisma db migrate` when they start. To change the schema, in `backend/`:

1. Edit `contract.prisma`.
2. `pnpm prisma contract emit`
3. `pnpm prisma migration plan --name <what-changed>`. If the change would lose data, it asks you to confirm with `--rename` or `--delete`.
4. `pnpm prisma db migrate`, then commit the new folder under `backend/migrations/app/` and its snapshot under `backend/migrations/snapshots/`.

Don't use `prisma db update`: it changes the database without a migration, so prod would never get the change.

## USDA foods

Two tables are filled from [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets). No API key is needed.

- `USDAFoods`: raw ingredients from the Foundation and SR Legacy datasets, for the text search.
- `USDABrandedFoods`: packaged products from the Branded Foods dataset (about 200 MB zipped, 3 GB of JSON), for the barcode scanner. They are kept apart so that the ingredient search stays fast. Barcodes are stored as GTIN-14 (padded with zeros), so UPC-A and EAN-13 scans find the same product.

A scanned barcode is looked up in Open Food Facts (from the browser) and in `USDABrandedFoods` (`GET /api/usda/barcode/:code`) at the same time. The first to find the product wins, and the other lookup is cancelled.

- **Prod:** the `usda-sync` container fills the tables when it starts, then a daily cron job (`backend/crontab`) looks for a new release. It only downloads a release that isn't imported yet (`USDADataset` table). Ingredients are added, updated and removed to match the release. Branded foods are replaced in one transaction while the file streams in, and lookups keep seeing the previous release until it commits.
- **Dev:** run `pnpm usda:sync` in `backend/` (needs `unzip`). Add `--force` to import again, e.g. after changing the categories or nutrients kept in `backend/src/scripts/sync-usda.ts`.

## Authentication

Users sign in with a 6-digit code sent by email ([Resend](https://resend.com)), typed into the app. Signup and login are the same flow.

- **Session:** a random token in an `HttpOnly`, `SameSite=Lax` cookie (`__Host-session` over HTTPS). Postgres stores only its SHA-256 hash (`Session` table). It lasts 90 days and is extended whenever the app is used, so active users stay signed in.
- **Offline:** the app caches the signed-in user in IndexedDB and opens in its signed-in state without the network. Back online, it checks `GET /api/auth/me`; a `401` signs the user out.
- **Dev:** leave `RESEND_API_KEY` empty in `backend/.env` and the code is printed in the backend console (`[auth] dev mailer: …`).
- **Prod:** set `RESEND_API_KEY` and `MAIL_FROM` (a sender on a domain verified in Resend) in `.env.prod`. Over plain http (e.g. `http://localhost:8080`), set `COOKIE_SECURE=false` or the browser will drop the cookie.
- **Routes:** `POST /api/auth/request-code`, `POST /api/auth/verify-code`, `GET /api/auth/me`, `POST /api/auth/logout`. Protect a route with `requireAuth` from `backend/src/auth/middleware.ts`; the user is then in `c.var.user`.

## AI allowances and supporters

Each AI request costs money, so each user has an allowance. People who support Scale on Tipeee (3 € a month) become **supporters**: they stop counting, with only a fair-use cap against abuse (`AI_SUPPORTER_DAILY_CAP`). The numbers live in `shared/src/ai.ts` (`AI_ALLOWANCES`):

| | Free | Supporter |
|---|---|---|
| Meal estimates | 1/day, 15/month | 20/day |
| Label readings | 1/day | 20/day |
| Attempts, per kind | 3/day | 60/day |

- A **use** is an answer with a result. A refusal (no food, unreadable label…) or a provider failure gives the use back. An **attempt** is any request sent to the provider, so retries are capped too. Days and months are UTC.
- The counts are in `AiUsage`, one row per user, kind and day. They're taken in one transaction before the provider is asked, so two requests at once can't both take the last one. Over a limit, the API answers `402 { error: 'quota_reached', scope: 'day' | 'month' | 'global' }`. `GET /api/ai/quota` tells what is left.
- `AI_FREE_MONTHLY_CAP` (default 1000) caps free users' attempts, all of them together, per month (`AiFreeMonth`). Supporters aren't counted. The burst limit (10/min, 100/day per user) still applies to everyone.
- `SUPPORT_URL`: the Tipeee page. While it's empty, the app shows no support link.

A user is a supporter while `User.supporterUntil` is in the future. It's set by hand, from the email they used on Tipeee (or sent there):

- **Prod:** `./prod.sh grant a@example.com b@example.com [--days 35]`
- **Dev:** `pnpm supporter:grant a@example.com [--days 35]` in `backend/`

It sets `supporterUntil` to today + days (35 by default, a month and some slack) and never shortens a later date. It lists the emails that match no account.

**Tests:** `pnpm test` in `backend/` runs the allowance tests against the database in `DATABASE_URL` (the dev one, migrated: start it with `./dev.sh`). They work in 2099 and remove what they create.
