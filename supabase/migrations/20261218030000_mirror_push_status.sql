-- One row describing how far behind the standby mirror is.
--
-- The host pushes changed rows to the gymeg-standby Supabase project every 15
-- minutes (mirror-push.sh). Nothing watched that push, so a silently stalled
-- mirror would keep looking healthy from the outside. The push writes one row
-- here after every run and /api/health publishes its age as mirror_lag_minutes,
-- which lets the existing external monitor alert on it without a new channel.
--
-- The row is written by the host as a superuser, so no write grant is needed for
-- the runtime role; it only needs to read.
SET lock_timeout='5s';

CREATE TABLE IF NOT EXISTS gymos.mirror_push_status (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  pushed_at timestamptz NOT NULL,
  newest_row_at timestamptz,
  tables_ok integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gymos_app') THEN
    EXECUTE 'GRANT SELECT ON gymos.mirror_push_status TO gymos_app';
  END IF;
END $$;

-- Global, not tenant-scoped: one row for the whole project, no club column, and the
-- runtime role may only read it. Deliberately no RLS policy, because a policy-less
-- enabled RLS would deny that read and silently remove the field from /api/health.
COMMENT ON TABLE gymos.mirror_push_status IS
  'One global row: how far behind the standby mirror is. Not tenant-scoped (no club column); gymos_app has SELECT only.';
