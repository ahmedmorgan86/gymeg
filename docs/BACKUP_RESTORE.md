# Backup and restore

GymEG keeps a daily encrypted backup of the database and checks, every day, that it restores.

## What runs
- Workflow `.github/workflows/backup.yml`, every day at 01:40 UTC (03:40 Cairo, winter).
- `scripts/backup-dump.sh` dumps the `gymos` schema (all clubs' data) and the sign-in accounts (`auth.users`, `auth.identities`), packs both into one archive and encrypts it with AES-256 (PBKDF2).
- The same job restores that archive into an empty Postgres 17 container with `scripts/backup-restore.sh` and checks that the tenants came back. The job fails if the restore fails, and GitHub emails the repository owner.
- The encrypted archive is kept 14 days as the workflow artifact `gymeg-backup-encrypted`.

## Secrets
- GitHub Actions secrets `GYMEG_BACKUP_DATABASE_URL` and `GYMEG_BACKUP_PASSPHRASE` (write-only).
- The passphrase is also saved in the owner's vault as "GymEG daily backup encryption passphrase". Without it an archive cannot be opened.

## Restore by hand
1. Download the artifact from the Actions run (Summary, Artifacts) and unzip it.
2. Create an empty Supabase project (or any Postgres 17 database).
3. Run: `GYMEG_BACKUP_PASSPHRASE=... scripts/backup-restore.sh gymeg-backup-<time>.tar.enc "<target connection string>"` with `postgresql-client-17` installed.
4. Point the app's database settings at the new project and run the migrations check (`node scripts/migrate.mjs`).

The restore time is printed on the last line and shown in the workflow log of each daily run.
