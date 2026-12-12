-- Keep the last few runs, not only the latest.
-- The heartbeat answered "when did it last run" but could not answer "did the 22:00
-- run fire", because every run overwrote the one before it. Five entries is enough
-- to see a cadence and a gap without turning an operational table into a log.
ALTER TABLE gymos.messaging_cron_runs
  ADD COLUMN IF NOT EXISTS recent jsonb NOT NULL DEFAULT '[]'::jsonb;
