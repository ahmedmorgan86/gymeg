-- Execution trace for the daily WhatsApp automation job.
-- The Vercel cron and the VM fallback both write here, so the fallback can tell
-- "Vercel already ran it today" from "nobody ran it" instead of assuming that a
-- reachable site means the cron executed. Operational metadata only: no club,
-- member or message data, so the table carries no per-owner RLS policy.
CREATE TABLE IF NOT EXISTS gymos.messaging_cron_runs (
  name text PRIMARY KEY,
  last_started_at timestamptz,
  last_finished_at timestamptz,
  last_status text,
  last_sent integer,
  last_source text,
  last_detail jsonb,
  runs bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON gymos.messaging_cron_runs TO gymos_app;
