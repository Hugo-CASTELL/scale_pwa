#!/usr/bin/env bash
# Run scale_pwa in production mode with Docker Compose (postgres + backend + nginx frontend).
# Usage: ./prod.sh          build images and start the stack
#        ./prod.sh down     stop the stack (data is kept)
#        ./prod.sh logs     follow the logs
#        ./prod.sh reset    stop the stack and delete the production database volume
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

command -v docker >/dev/null 2>&1 || { echo "error: 'docker' is required but not installed." >&2; exit 1; }

if [[ ! -f .env.prod ]]; then
  cp .env.prod.example .env.prod
  echo "warning: created .env.prod from .env.prod.example — change the password before any real deployment."
fi

compose() { docker compose -f compose.prod.yaml --env-file .env.prod "$@"; }

case "${1:-up}" in
  up)
    echo "==> Building and starting the production stack…"
    compose up -d --build --wait
    port="$(grep -E '^APP_PORT=' .env.prod | cut -d= -f2 || true)"
    echo "==> App is running at http://localhost:${port:-8080} (API under /api)"
    echo "    Logs: ./prod.sh logs   Stop: ./prod.sh down"
    ;;
  down)  compose down ;;
  logs)  compose logs -f ;;
  reset) compose down -v ;;
  *) echo "usage: $0 [up|down|logs|reset]" >&2; exit 1 ;;
esac
