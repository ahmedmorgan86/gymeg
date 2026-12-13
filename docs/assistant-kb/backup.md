# Backup and restore

Two different things share the name; keep them apart.

## 1. The club's own export, inside the app

- A club can export a backup and restore it (`app/lib/backup.ts`).
- The file is **validated before it is applied**: `validateBackup` parses the whole
  state against the schema, so a damaged or foreign file is refused rather than
  half-applied.
- Restore runs through a staged transfer with per-section digests
  (`app/lib/backup-v3.ts`), and a download is taken from a repeatable-read snapshot
  with one retry, so a backup is never a silent mix of two moments.

## 2. The operator's encrypted database dump

`scripts/backup-dump.sh`:

- dumps the whole `gymos` schema plus the sign-in account rows (`auth.users`,
  `auth.identities`),
- packs them into a tar and encrypts it **AES-256-CBC with PBKDF2 (200,000
  iterations, salted)** using the passphrase in `GYMEG_BACKUP_PASSPHRASE`,
- writes `gymeg-backup-<UTC timestamp>.tar.enc` into `OUT_DIR`.

`scripts/backup-restore.sh` restores such an archive into an **empty** database.

## What this file does not claim

The repository contains the dump and restore scripts; it does not contain the
schedule that runs them, the storage they land in, or how many copies are kept.
That is the operator's side, so the assistant must not state a schedule or a copy
count. If asked, it says the encrypted daily dump exists and that the schedule and
retention are the operator's, and points to support.
