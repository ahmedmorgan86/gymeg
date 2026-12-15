-- Two things the egress work needs, and both are additive.
--
-- 1. A shared lease for the WhatsApp auto-sync. Its guard was an in-memory Map, so two instances
--    meant two sweeps and a redeploy meant an immediate third. Measured on 15 December the pull
--    rate was one a minute against an intended one every five. A row with a timestamp makes the
--    rate one sweep per interval across the fleet.
--
-- 2. A meter for the traffic the current one cannot see. `gym_egress_minute` is keyed by owner, so
--    it can only count reads that know their club, and it only wraps `withScope`. The Supabase bar
--    moved 287 MB in 80 minutes on 15 December while the meter recorded 22 MB an hour, so roughly
--    nine tenths of the bill is invisible to it. This table counts every driver reply regardless of
--    ownership, labelled by the route that asked or `pool:direct`. No owner, no club data, no
--    statement text.

CREATE TABLE IF NOT EXISTS gymos.whatsapp_sync_lease(
  owner_id text PRIMARY KEY,
  last_run_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE gymos.whatsapp_sync_lease ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.whatsapp_sync_lease FORCE ROW LEVEL SECURITY;
DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='gymos' AND tablename='whatsapp_sync_lease' AND policyname='whatsapp_sync_lease_worker') THEN
    CREATE POLICY whatsapp_sync_lease_worker ON gymos.whatsapp_sync_lease TO gymos_app USING (true) WITH CHECK (true);
  END IF;
END $policy$;
REVOKE ALL ON gymos.whatsapp_sync_lease FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON gymos.whatsapp_sync_lease TO gymos_app;

/**
 * Claim the sweep for this owner, or return nothing when another instance holds it.
 *
 * Atomic by construction: the UPDATE only fires when the row is older than the interval, so two
 * callers racing produce one winner and no lock is held across the sweep.
 */
CREATE OR REPLACE FUNCTION gymos.whatsapp_sync_claim(p_owner text, p_interval_seconds int DEFAULT 300)
RETURNS boolean LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog,gymos AS $$
  INSERT INTO gymos.whatsapp_sync_lease(owner_id,last_run_at) VALUES(p_owner,now())
  ON CONFLICT(owner_id) DO UPDATE SET last_run_at=now()
   WHERE gymos.whatsapp_sync_lease.last_run_at < now() - make_interval(secs=>p_interval_seconds)
  RETURNING true
$$;
REVOKE ALL ON FUNCTION gymos.whatsapp_sync_claim(text,int) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.whatsapp_sync_claim(text,int) TO gymos_app;

CREATE TABLE IF NOT EXISTS gymos.egress_global(
  bucket timestamptz NOT NULL,
  route text NOT NULL,
  requests bigint NOT NULL DEFAULT 0,
  bytes bigint NOT NULL DEFAULT 0,
  PRIMARY KEY(bucket,route)
);
CREATE INDEX IF NOT EXISTS egress_global_bucket ON gymos.egress_global(bucket DESC);
ALTER TABLE gymos.egress_global ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.egress_global FORCE ROW LEVEL SECURITY;
DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='gymos' AND tablename='egress_global' AND policyname='egress_global_app') THEN
    CREATE POLICY egress_global_app ON gymos.egress_global TO gymos_app USING (true) WITH CHECK (true);
  END IF;
END $policy$;
REVOKE ALL ON gymos.egress_global FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON gymos.egress_global TO gymos_app;
