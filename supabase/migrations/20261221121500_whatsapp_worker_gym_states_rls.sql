-- Automated WhatsApp went silent on 2026-12-21 because the worker could not see the settings row.
--
-- gymos.gym_states carried one policy, partition_runtime, FOR ALL, scoped to the owner alone
-- (USING user_id = current_setting('app.gym_owner')). The messaging worker connects under its own
-- setting, app.messaging_worker = '1', so every SELECT on gym_states returned no row, the settings
-- read came back empty, and every automated outbox row was filtered out of the claim query.
--
-- The fix is a second, SELECT-only policy rather than a change to the owner policy. Permissive
-- policies combine with OR, so the worker gets its read and nothing else moves: partition_runtime
-- keeps its USING and its WITH CHECK, and DELETE stays owner-only. Widening partition_runtime's
-- USING would have made every club's row deletable from a worker session, because DELETE is
-- governed by USING alone (2026-12-21 review).
--
-- The worker is not a separate identity. It is a session setting the app sets itself
-- (app/api/cron/whatsapp-health/route.ts: SELECT set_config('app.messaging_worker','1',true)) on a
-- connection that authenticates as gymos_app, and db/postgres.sql grants gymos_app
-- SELECT,INSERT,UPDATE,DELETE on every table in gymos. Anything able to run that SET under
-- gymos_app reads every club's settings row. That is the known limit of this design, and this
-- policy does not widen it beyond a read of gym_states.
--
-- Idempotent on purpose: gymos.schema_migrations is drifted and migrations in this project have
-- been applied by hand (see docs/schema-migrations-ledger-drift.md), so a re-run must be safe.

SET lock_timeout='5s';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'gymos'
      AND tablename = 'gym_states'
      AND policyname = 'worker_read'
  ) THEN
    CREATE POLICY worker_read ON gymos.gym_states
      FOR SELECT TO gymos_app
      USING (current_setting('app.messaging_worker'::text, true) = '1'::text);
  END IF;
END
$$;
