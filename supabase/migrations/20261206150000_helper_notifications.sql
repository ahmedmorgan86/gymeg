-- The Windows background helper holds its own revocable token and long-polls for
-- the same staff alerts the push channels carry. Nothing here is readable without
-- a paired device token; the token is stored only as a hash.
CREATE TABLE IF NOT EXISTS gymos.helper_devices (
  owner_id text NOT NULL,
  device_id text NOT NULL,
  token_hash text NOT NULL,
  name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked boolean NOT NULL DEFAULT false,
  PRIMARY KEY(owner_id, device_id)
);
CREATE TABLE IF NOT EXISTS gymos.helper_alerts (
  owner_id text NOT NULL,
  id text NOT NULL,
  branch text NOT NULL DEFAULT '',
  title text NOT NULL,
  body text NOT NULL,
  url text NOT NULL DEFAULT '/clubs',
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  PRIMARY KEY(owner_id, id)
);
CREATE INDEX IF NOT EXISTS helper_alerts_pending ON gymos.helper_alerts(owner_id, created_at) WHERE delivered_at IS NULL;
ALTER TABLE gymos.helper_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.helper_devices FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos.helper_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.helper_alerts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS helper_devices_scope ON gymos.helper_devices;
DROP POLICY IF EXISTS helper_alerts_scope ON gymos.helper_alerts;
CREATE POLICY helper_devices_scope ON gymos.helper_devices TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));
CREATE POLICY helper_alerts_scope ON gymos.helper_alerts TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.helper_devices,gymos.helper_alerts FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gymos.helper_devices,gymos.helper_alerts TO gymos_app;
