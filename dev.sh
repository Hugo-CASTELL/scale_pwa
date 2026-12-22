#!/usr/bin/env bash
# Start scale_pwa in development mode on this machine.
#   - PostgreSQL runs in Docker (postgres/compose.yaml)
#   - Backend (tsx watch) and frontend (Vite) run natively with hot reload
# Usage: ./dev.sh            start everything (Ctrl+C stops backend + frontend)
#        ./dev.sh --stop-db  also stop the Postgres container on exit
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

STOP_DB=false
[[ "${1:-}" == "--stop-db" ]] && STOP_DB=true

for cmd in docker node pnpm; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "error: '$cmd' is required but not installed." >&2; exit 1; }
done

# Create .env files from their examples on first run
for dir in postgres backend; do
  if [[ ! -f "$dir/.env" ]]; then
    cp "$dir/.env.example" "$dir/.env"
    echo "warning: created $dir/.env from $dir/.env.example — review it."
  fi
done

echo "==> Starting PostgreSQL (docker)…"
docker compose -f postgres/compose.yaml up -d --wait

if [[ ! -d node_modules || ! -d backend/node_modules || ! -d frontend/node_modules ]]; then
  echo "==> Installing workspace dependencies…"
  pnpm install
fi

echo "==> Syncing database schema with the Prisma contract…"
(cd backend && pnpm prisma contract emit && pnpm prisma db update)
# Each schema change leaves a contract snapshot behind: keep only the one the db ref uses.
prune_snapshots() {
  local dir=backend/migrations/snapshots ref=backend/migrations/app/refs/db.json current
  [[ -d "$dir" && -f "$ref" ]] || return 0
  current="$(sed -n 's/.*"hash": *"\([0-9a-f]*\)".*/\1/p' "$ref")"
  [[ -n "$current" ]] || return 0
  find "$dir" -mindepth 1 -maxdepth 1 -type d ! -name "$current" -exec rm -rf {} +
}
prune_snapshots

PIDS=()
cleanup() {
  trap - EXIT INT TERM
  echo
  echo "==> Stopping backend and frontend…"
  for pid in "${PIDS[@]}"; do
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
  if $STOP_DB; then
    docker compose -f postgres/compose.yaml stop
  else
    echo "    PostgreSQL is still running. Stop it with: docker compose -f postgres/compose.yaml stop"
  fi
}
trap cleanup EXIT INT TERM

# Run a command in its own process group, prefixing each output line
run() {
  local name="$1" dir="$2"; shift 2
  setsid bash -c "cd '$dir' && exec $* 2>&1 | sed -u 's/^/[$name] /'" &
  PIDS+=("$!")
}

echo "==> Starting backend (http://localhost:3000) and frontend (http://localhost:5173)…"
run api backend  pnpm dev
run web frontend pnpm dev

# Exit as soon as either process stops
wait -n
