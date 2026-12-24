#!/bin/sh
# Dumps the app's database into /backups (BACKUP_DIR on the host), then deletes the dumps
# older than BACKUP_KEEP_DAYS. Run daily by the backup service (compose.prod.yaml);
# `./prod.sh backup` runs it now. The connection comes from PGHOST, PGUSER, PGPASSWORD and
# PGDATABASE.
#
# The USDA tables are dumped without their rows: the data is public and gigabytes big, and
# after a restore the usda-sync service imports it again (USDADataset is empty then).
set -eu

file="/backups/scale-$(date -u +%Y-%m-%dT%H%MZ).dump"
# Written under another name first: a dump that fails halfway never looks like a good one.
pg_dump --format=custom \
  --exclude-table-data='"USDAFoods"' \
  --exclude-table-data='"USDABrandedFoods"' \
  --exclude-table-data='"USDADataset"' \
  --file="$file.partial"
mv "$file.partial" "$file"

find /backups -name 'scale-*.dump' -mtime +"${BACKUP_KEEP_DAYS:-14}" -delete
find /backups -name 'scale-*.partial' -mmin +60 -delete
echo "[backup] wrote $file ($(du -h "$file" | cut -f1))"
