-- One row a minute per club and route: how many requests, and how many bytes they pulled
-- out of Postgres. The Supabase bill is Shared Pooler Egress, and until now the only way to
-- attribute it was to guess from statements. Additive only, prunes itself, and nothing in a
-- user request ever waits on it.
CREATE TABLE IF NOT EXISTS gymos.gym_egress_minute(
  owner_id text NOT NULL,
  route text NOT NULL,
  bucket timestamptz NOT NULL,
  requests integer NOT NULL DEFAULT 0,
  bytes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY(owner_id,route,bucket)
);
CREATE INDEX IF NOT EXISTS gym_egress_minute_bucket ON gymos.gym_egress_minute(bucket);
ALTER TABLE gymos.gym_egress_minute ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_egress_minute FORCE ROW LEVEL SECURITY;
DO $policy$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='gymos' AND tablename='gym_egress_minute' AND policyname='gym_egress_minute_runtime') THEN CREATE POLICY gym_egress_minute_runtime ON gymos.gym_egress_minute TO gymos_app USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true)); END IF; END $policy$;
REVOKE ALL ON gymos.gym_egress_minute FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gymos.gym_egress_minute TO gymos_app;
