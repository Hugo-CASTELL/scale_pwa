#!/bin/sh
set -e
# Bring the database schema in line with the Prisma contract, then start the server.
# Once real migrations exist (prisma migration plan), switch this to `prisma db migrate`.
pnpm prisma db update --no-advance-ref --no-interactive
exec node dist/index.js
