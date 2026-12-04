#!/usr/bin/env bash
# Daily encrypted backup of the GymEG database.
#
#   GYMEG_BACKUP_DATABASE_URL   postgres connection string (session pooler or direct)
#   GYMEG_BACKUP_PASSPHRASE     passphrase used to encrypt the archive
#
# Output: $OUT_DIR/gymeg-backup-<UTC timestamp>.tar.enc  (AES-256, PBKDF2)
# The archive holds two pg_dump custom-format files:
#   gymos.dump      the whole gymos schema (structure and data)
#   auth-users.dump the data of auth.users and auth.identities (sign-in accounts)
# Nothing is printed except file names and sizes.
set -euo pipefail
: "${GYMEG_BACKUP_DATABASE_URL:?missing}" "${GYMEG_BACKUP_PASSPHRASE:?missing}"
OUT_DIR="${OUT_DIR:-.}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pg_dump "$GYMEG_BACKUP_DATABASE_URL" --format=custom --no-owner --no-privileges --schema=gymos --file="$work/gymos.dump"
pg_dump "$GYMEG_BACKUP_DATABASE_URL" --format=custom --no-owner --no-privileges --data-only --table=auth.users --table=auth.identities --file="$work/auth-users.dump"
tar -C "$work" -cf "$work/backup.tar" gymos.dump auth-users.dump
mkdir -p "$OUT_DIR"
out="$OUT_DIR/gymeg-backup-$stamp.tar.enc"
openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -in "$work/backup.tar" -out "$out" -pass env:GYMEG_BACKUP_PASSPHRASE
ls -l "$out" | awk '{print $5" bytes "$9}'
