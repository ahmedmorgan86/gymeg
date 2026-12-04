#!/usr/bin/env bash
# Restore an encrypted GymEG backup into an EMPTY Postgres database.
#
#   scripts/backup-restore.sh <archive.tar.enc> <target connection string>
#   GYMEG_BACKUP_PASSPHRASE must be set.
#
# Needs postgresql-client 17 (pg_restore). Restores the gymos schema, then the
# auth users. For a fresh Supabase project, run it against the project's database
# connection string; auth.users and auth.identities already exist there.
set -euo pipefail
archive="${1:?archive}"; target="${2:?target connection string}"
: "${GYMEG_BACKUP_PASSPHRASE:?missing}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
start=$(date +%s)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "$archive" -out "$work/backup.tar" -pass env:GYMEG_BACKUP_PASSPHRASE
tar -C "$work" -xf "$work/backup.tar"
# Roles and the auth schema may not exist on a plain Postgres target.
psql "$target" -v ON_ERROR_STOP=1 -q <<'SQL'
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='gymos_app') THEN CREATE ROLE gymos_app NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $$;
SQL
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$target" "$work/gymos.dump"
if psql "$target" -Atqc "select to_regclass('auth.users')" | grep -q users; then
  pg_restore --no-owner --no-privileges --data-only --dbname="$target" "$work/auth-users.dump" || echo "auth users restore skipped (rows may already exist)"
else
  echo "auth.users not present on the target: skipped auth users (plain Postgres test target)"
fi
echo "restore finished in $(( $(date +%s) - start )) s"
