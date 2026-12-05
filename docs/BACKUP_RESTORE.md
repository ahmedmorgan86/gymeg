# Backup and restore

GymEG takes one encrypted backup of the database every night and verifies it the next morning.

## What runs

- **Daily dump:** the "GymEG daily DB backup" task runs at 03:00 Cairo. It writes `gymeg-database-<YYYYMMDD>-0302.dump.gpg` into the Google Drive backup folder (inside `GymEG encrypted recovery` → `daily-auto`). The archive is a PostgreSQL custom-format dump of the `gymos` schema, encrypted with the recovery-archive passphrase kept in the vault.
- **Morning check:** the same task reopens the newest archive each morning, decrypts it, and runs `pg_restore -l` on it to prove the file is complete and readable.
- **Retention:** the last dumps stay in Drive; nine `gymeg-database-2026…` archives were present on 2026-12-05.

There is no GitHub Actions backup workflow. `scripts/backup-dump.sh` and `scripts/backup-restore.sh` remain in the repo as the reference implementation of the dump and the restore, but nothing in CI runs them, and no database URL is stored in GitHub secrets. The old `backup.yml` was removed because it could never run: it needed a `GYMEG_BACKUP_DATABASE_URL` secret that was deliberately never created, so every dispatch failed at the dump step.

## Restore by hand

Proven on 2026-12-05 against that morning's archive.

1. Install the PostgreSQL 17 client and server (`postgresql-17`, `postgresql-client-17`). Older clients cannot read these archives: `pg_restore` reports `unsupported version (1.16) in file header`.
2. Download the newest `gymeg-database-<date>-0302.dump.gpg` from Drive.
3. Decrypt it with the recovery-archive passphrase from the vault:

   ```
   gpg --batch --passphrase-file <passphrase-file> -o /tmp/db.dump -d gymeg-database-<date>-0302.dump.gpg
   ```

4. Create an empty database and restore into it:

   ```
   initdb -D /tmp/pgrt -U postgres --auth=trust
   pg_ctl -D /tmp/pgrt -o "-p 55434 -k /tmp -c listen_addresses=''" -l /tmp/pgrt.log start
   createdb -h /tmp -p 55434 -U postgres scratch
   pg_restore -h /tmp -p 55434 -U postgres -d scratch --no-owner --no-privileges /tmp/db.dump
   ```

5. Expect `pg_restore` to exit non-zero. On a bare cluster the only errors are grants for the application roles `gymos_app` and `gymos_refs_maint`, which do not exist there. Any error about a table, column or data row means the archive is not usable.
6. Check the data landed:

   ```
   psql -h /tmp -p 55434 -U postgres -d scratch -tAc \
     "select (select count(*) from gymos.tenants), (select count(*) from gymos.gym_states), (select count(*) from gymos.gym_entities)"
   ```

   The 2026-12-05 archive restored 5 tenants, 3 workspace state rows, 997 entities and 59 tables in the `gymos` schema.

7. Drop the scratch cluster when finished: `pg_ctl -D /tmp/pgrt stop -m fast` and delete the decrypted dump. Never point a restore at production.

## Never

- Never publish a backup archive as a downloadable artifact while the repository is public.
- Never commit a dump, a decrypted dump or the passphrase.
