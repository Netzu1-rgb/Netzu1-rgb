#!/usr/bin/env bash
# Daily encrypted backup of the production database (public + private + auth schemas).
# Needs SUPABASE_DB_URL (pooler connection string, read-only user) and BACKUP_PASSPHRASE.
# Output: <dir>/truevento-YYYY-MM-DD.dump.gpg  (only the encrypted file is left on disk)
# Usage: scripts/backup-db.sh [output-dir]
set -euo pipefail
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL is not set}"
: "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is not set}"
[ "${#BACKUP_PASSPHRASE}" -ge 20 ] || { echo "BACKUP_PASSPHRASE must have at least 20 characters" >&2; exit 1; }

DUMP="${PG_DUMP:-pg_dump}"
RESTORE="${PG_RESTORE:-pg_restore}"
OUT="${1:-backup}"
mkdir -p "$OUT"
RAW="$OUT/truevento-$(date -u +%Y-%m-%d).dump"
trap 'rm -f "$RAW"' EXIT   # never leave an unencrypted dump behind, even when something fails

"$DUMP" "$SUPABASE_DB_URL" --format=custom --no-owner --no-privileges -n public -n private -n auth > "$RAW"

# a dump that is empty or cut short must fail the job, not be kept as a "good" backup
SIZE=$(wc -c < "$RAW")
[ "$SIZE" -gt 20000 ] || { echo "dump too small ($SIZE bytes): something is wrong" >&2; rm -f "$RAW"; exit 1; }
"$RESTORE" -l < "$RAW" > /dev/null || { echo "dump is not readable" >&2; rm -f "$RAW"; exit 1; }

gpg --batch --yes --quiet --pinentry-mode loopback --symmetric --cipher-algo AES256 \
    --passphrase-fd 3 --output "$RAW.gpg" "$RAW" 3<<<"$BACKUP_PASSPHRASE"
rm -f "$RAW"
echo "encrypted backup: $RAW.gpg ($(wc -c < "$RAW.gpg") bytes)"
