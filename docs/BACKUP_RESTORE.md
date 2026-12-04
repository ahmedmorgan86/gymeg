# Backup and restore

GymEG keeps a daily encrypted backup of the database and checks, every day, that it restores.

## What runs
- The daily backup runs outside GitHub: an encrypted dump of the database is uploaded every night to the owner's Google Drive (folder "GymEG encrypted recovery", last 14 kept). Member photo files are not part of it, only their data.
- `scripts/backup-dump.sh` and `scripts/backup-restore.sh` are the repo versions of the dump and the restore. `.github/workflows/backup.yml` runs them with a restore check into an empty Postgres 17. It is manual only: while the repository is public, an encrypted customer-data archive must not be published as a downloadable artifact. Turn the schedule on only after the repository is private.

## Secrets (for the manual workflow)
- GitHub Actions secrets `GYMEG_BACKUP_DATABASE_URL` and `GYMEG_BACKUP_PASSPHRASE` (write-only). The database URL secret is removed while the workflow is off.

## Restore by hand
1. Download the newest encrypted archive from the Drive folder (or from a manual workflow run).
2. Create an empty Supabase project (or any Postgres 17 database).
3. Run: `GYMEG_BACKUP_PASSPHRASE=... scripts/backup-restore.sh gymeg-backup-<time>.tar.enc "<target connection string>"` with `postgresql-client-17` installed.
4. Point the app's database settings at the new project and run the migrations check (`node scripts/migrate.mjs`).

The restore time is printed on the last line and shown in the workflow log of each daily run.
