SET lock_timeout='5s';

-- Platform transactional mail (the club's welcome, invoices and payment receipts).
-- One row holds the relay credentials. It is readable only through the function below,
-- so no club query and no API response can ever carry the credential: the table itself
-- is closed to the application role.
CREATE TABLE IF NOT EXISTS gymos.system_email_settings (
  id integer PRIMARY KEY CHECK(id=1),
  payload jsonb NOT NULL DEFAULT '{}',
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE gymos.system_email_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.system_email_settings FORCE ROW LEVEL SECURITY;
REVOKE ALL ON gymos.system_email_settings FROM PUBLIC,anon,authenticated,gymos_app;
INSERT INTO gymos.system_email_settings(id) VALUES(1) ON CONFLICT(id) DO NOTHING;

CREATE OR REPLACE FUNCTION gymos.system_email_config()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path=gymos,pg_temp
AS $$ SELECT payload FROM gymos.system_email_settings WHERE id=1 $$;
REVOKE ALL ON FUNCTION gymos.system_email_config() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.system_email_config() TO gymos_app;

COMMENT ON FUNCTION gymos.system_email_config() IS
  'Relay settings for system email. Callable by the application role; the table it reads is not.';
