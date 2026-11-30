-- Per-club SMS Gateway credentials entered by the club manager. Secrets are AES-256-GCM sealed by the app
-- (GYMOS_SECRETS_KEY); the database never holds plaintext. Strict gymos_app RLS by owner.
CREATE TABLE IF NOT EXISTS gymos.sms_connections (
  owner_id text NOT NULL,
  branch text NOT NULL,
  provider text NOT NULL DEFAULT 'smsgate' CHECK (provider = 'smsgate'),
  username_sealed text NOT NULL,
  password_sealed text NOT NULL,
  username_hint text NOT NULL DEFAULT '',
  updated_by text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  tests_day text,
  tests_count integer NOT NULL DEFAULT 0,
  last_test_at timestamptz,
  last_test_ok boolean,
  PRIMARY KEY (owner_id, branch)
);
ALTER TABLE gymos.sms_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.sms_connections FORCE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.sms_connections TO gymos_app;
DROP POLICY IF EXISTS sms_connections_scope ON gymos.sms_connections;
CREATE POLICY sms_connections_scope ON gymos.sms_connections TO gymos_app
  USING (owner_id = current_setting('app.gym_owner', true))
  WITH CHECK (owner_id = current_setting('app.gym_owner', true));
