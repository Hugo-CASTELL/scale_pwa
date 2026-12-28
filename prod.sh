#!/usr/bin/env bash
# Run scale_pwa in production mode with Docker Compose (postgres + backend + nginx frontend).
# Usage: ./prod.sh          build images and start the stack
#        ./prod.sh down     stop the stack (data is kept)
#        ./prod.sh logs     follow the logs
#        ./prod.sh reset    stop the stack and delete the production database volume
#        ./prod.sh backup   dump the database now (as the daily backup does)
#        ./prod.sh restore <file>  replace the database with a dump from BACKUP_DIR
#        ./prod.sh grant <emails…> [--days N]  make these users supporters (default 35 days)
# With TUNNEL_TOKEN set in .env.prod, the Cloudflare Tunnel (cloudflared) runs too.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

command -v docker >/dev/null 2>&1 || { echo "error: 'docker' is required but not installed." >&2; exit 1; }

if [[ ! -f .env.prod ]]; then
  cp .env.prod.example .env.prod
  echo "warning: created .env.prod from .env.prod.example — change the password before any real deployment."
fi

profiles=()
grep -qE '^TUNNEL_TOKEN=.+' .env.prod && profiles=(--profile tunnel)
compose() { docker compose -f compose.prod.yaml --env-file .env.prod "${profiles[@]}" "$@"; }

case "${1:-up}" in
  up)
    echo "==> Building and starting the production stack…"
    compose up -d --build --wait
    port="$(grep -E '^APP_PORT=' .env.prod | cut -d= -f2 || true)"
    echo "==> App is running at http://localhost:${port:-8080} (API under /api)"
    if [[ ${#profiles[@]} -gt 0 ]]; then
      echo "    Public through the Cloudflare Tunnel (cloudflared)"
    else
      echo "    No TUNNEL_TOKEN in .env.prod: only reachable from this machine"
    fi
    echo "    Logs: ./prod.sh logs   Stop: ./prod.sh down"
    ;;
  down)  compose down ;;
  logs)  compose logs -f ;;
  reset) compose down -v ;;
  backup) compose exec backup sh /backup/backup.sh ;;
  restore)
    file="${2:-}"
    [[ -f "$file" ]] || { echo "usage: $0 restore <file.dump>" >&2; exit 1; }
    read -r -p "Replace the production database with $file? Everything logged since is lost. [y/N] " answer
    [[ "$answer" == [yY] ]] || exit 1
    # Nothing may write while the tables are replaced.
    compose stop backend usda-sync
    compose exec -T postgres sh -c 'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$file"
    # usda-sync imports the USDA data again when it starts: the dump has none.
    compose start backend usda-sync
    echo "==> Restored $file"
    ;;
  grant)
    shift
    [[ $# -gt 0 ]] || { echo "usage: $0 grant <email>… [--days N]" >&2; exit 1; }
    compose exec -T backend node dist/scripts/grant-supporter.js "$@"
    ;;
  *) echo "usage: $0 [up|down|logs|reset|backup|restore <file>|grant <emails…>]" >&2; exit 1 ;;
esac
