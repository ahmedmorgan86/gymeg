-- Automated WhatsApp went silent on 2026-12-21 because the worker could not see the settings row.
--
-- gymos.gym_states carried one policy, partition_runtime, scoped to the owner alone
-- (USING user_id = current_setting('app.gym_owner')). The messaging worker connects under its own
-- setting, app.messaging_worker = '1', so every SELECT on gym_states returned no row, the settings
-- read came back empty, and every automated outbox row was filtered out of the claim query.
--
-- Service was restored on the live database first, by hand, with a one-statement ALTER at
-- 2026-12-21T12:14Z. This file exists so a rebuild from db/postgres.sql, or a re-run of the
-- migrations, does not silently lose that fix and kill automated WhatsApp a second time.
--
-- Deliberately asymmetric: only USING widens, so the worker context can READ the settings row.
-- WITH CHECK stays owner-only, so the worker cannot write gym_states. Do not "tidy" this into a
-- symmetric policy - the worker needs to read a setting, not to change it.
--
-- Idempotent on purpose: gymos.schema_migrations is drifted and migrations in this project have
-- been applied by hand (see docs/schema-migrations-ledger-drift.md), so a re-run must be safe
-- rather than additive.

SET lock_timeout='5s';

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'gymos'
      AND tablename = 'gym_states'
      AND policyname = 'partition_runtime'
  ) THEN
    ALTER POLICY partition_runtime ON gymos.gym_states
      USING ((user_id = current_setting('app.gym_owner'::text, true))
             OR (current_setting('app.messaging_worker'::text, true) = '1'::text));
  ELSE
    CREATE POLICY partition_runtime ON gymos.gym_states TO gymos_app
      USING(user_id=current_setting('app.gym_owner',true) OR current_setting('app.messaging_worker',true)='1')
      WITH CHECK(user_id=current_setting('app.gym_owner',true));
  END IF;
END
$$;
