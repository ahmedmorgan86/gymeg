-- gymos.gym_assets — the logo/asset store for the migration that is still in progress.
--
-- This table was created on production (22 Dec 2026) and the code writes to it, but no file in
-- the repository created it: a fresh environment, a restore, or anyone reading this repository
-- had no way to know it exists. The schema drift check compares production against the SQL in
-- this directory, so the table is written here to match what production has.
--
-- Taken verbatim from `pg_dump -s -t gymos.gym_assets` on production at 06:47Z, 22 Dec 2026:
--   * owner_id is text, not uuid (the rest of gymos keys on the text form tenant:<uuid>);
--   * the key is composite (owner_id, kind, version) — there is no id column;
--   * bytes is bytea: the asset itself is stored in the row;
--   * no index beyond the primary key, no foreign key, no trigger, no policy, no sequence.
--
-- IF NOT EXISTS because the table already exists on production, where this runs as a no-op; on
-- an empty database it creates the table the code expects. Production's owner is postgres; the
-- owner is not set here so the statement runs under whichever role applies the migration.
--
-- The key is declared inside CREATE TABLE rather than with a separate ADD CONSTRAINT: a separate
-- ADD CONSTRAINT would fail on production, where the constraint already exists, and a migration
-- that cannot run twice is not a migration. Postgres names the inline key gym_assets_pkey, which
-- is the name production has.

CREATE TABLE IF NOT EXISTS gymos.gym_assets (
    owner_id text NOT NULL,
    kind text NOT NULL,
    version text NOT NULL,
    mime text NOT NULL,
    bytes bytea NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT gym_assets_pkey PRIMARY KEY (owner_id, kind, version)
);
