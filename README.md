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
