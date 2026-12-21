-- Two tables have row level security enabled but not forced, so an owner-run connection
-- bypasses every policy on them. Measured on production 2026-12-21: 76 tables enabled and
-- forced, 2 enabled not forced (these), 10 disabled entirely.
--
-- This migration only forces the two that already carry a policy. Forcing a table with no
-- policy denies every row to the runtime role, which is a blackout rather than a fix, so the
-- ten tables with no policy are deliberately not touched here - they need their policies in
-- the same migration that enables and forces them.
BEGIN;
ALTER TABLE IF EXISTS gymos.db_acquisition_samples FORCE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS gymos.db_acquisition_stats   FORCE ROW LEVEL SECURITY;
COMMIT;

-- Verify after applying (expect 0 rows):
--   SELECT relname FROM pg_class WHERE relnamespace='gymos'::regnamespace
--   AND relkind='r' AND relrowsecurity AND NOT relforcerowsecurity
--   AND relname IN ('db_acquisition_samples','db_acquisition_stats');
