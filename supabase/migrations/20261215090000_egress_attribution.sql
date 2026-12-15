-- Egress attribution: who moved the bytes, and what woke them.
--
-- The table already existed with one row per club, route and minute. Two facts decide what a
-- row means and cannot be recovered afterwards: which client build asked (an old client and a
-- new one behave differently, and a total that mixes them hides the fix), and whether the
-- request came from a timer or from a person (seven requests a minute overnight with 154 KB
-- each is a timer, and the route alone does not say so).
--
-- Both are additive columns with a safe default, and both join the primary key so the same
-- minute, route, build and trigger keeps accumulating in one row instead of splitting history.
ALTER TABLE gymos.gym_egress_minute ADD COLUMN IF NOT EXISTS client_build text NOT NULL DEFAULT 'unknown';
ALTER TABLE gymos.gym_egress_minute ADD COLUMN IF NOT EXISTS trigger_kind text NOT NULL DEFAULT 'unknown';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='gymos.gym_egress_minute'::regclass AND contype='p'
      AND pg_get_constraintdef(oid)='PRIMARY KEY (owner_id, route, bucket)'
  ) THEN
    ALTER TABLE gymos.gym_egress_minute DROP CONSTRAINT gym_egress_minute_pkey;
    ALTER TABLE gymos.gym_egress_minute ADD PRIMARY KEY(owner_id,route,bucket,client_build,trigger_kind);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS gym_egress_minute_route ON gymos.gym_egress_minute(bucket,route);
