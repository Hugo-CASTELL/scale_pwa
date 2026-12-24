#!/bin/sh
set -e
# Apply the migrations the database hasn't run yet (backend/migrations), then start the
# server. Only planned migrations run: never `db update`, which could drop data to match.
pnpm prisma db migrate --no-advance-ref
exec node dist/index.js
