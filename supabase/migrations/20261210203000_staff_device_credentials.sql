-- Device-bound biometric sign-in for the staff apps (manager and support).
--
-- One row per device a staff member enrolled from the manager or support app.
-- Only the sha256 of the device token is stored, so a database read cannot be
-- replayed as a sign-in. Nothing here holds a session or a refresh token: at
-- sign-in the server mints a fresh session for the user through the auth admin
-- API, so a credential cannot be traded for a long-lived token offline.
--
-- Each row is bound to the credential epoch that was current at enrolment.
-- "Sign out everywhere" bumps the epoch, which invalidates every device of that
-- user at once without having to find the rows first.
CREATE TABLE IF NOT EXISTS gymos.staff_device_credentials (
  token_hash text PRIMARY KEY,
  device_id text NOT NULL,
  user_id text NOT NULL,
  email text NOT NULL,
  client text NOT NULL CHECK (client IN ('android-management','android-support')),
  label text,
  version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  expires_at timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS staff_device_credentials_device
  ON gymos.staff_device_credentials (device_id);

CREATE INDEX IF NOT EXISTS staff_device_credentials_user
  ON gymos.staff_device_credentials (user_id) WHERE NOT revoked;

ALTER TABLE gymos.staff_device_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.staff_device_credentials FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_device_credentials_app ON gymos.staff_device_credentials;
CREATE POLICY staff_device_credentials_app ON gymos.staff_device_credentials
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.staff_device_credentials TO gymos_app;

-- One row per staff user, created on first enrolment and bumped by
-- "sign out everywhere". Absent means version 1.
CREATE TABLE IF NOT EXISTS gymos.staff_device_epoch (
  user_id text PRIMARY KEY,
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE gymos.staff_device_epoch ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.staff_device_epoch FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_device_epoch_app ON gymos.staff_device_epoch;
CREATE POLICY staff_device_epoch_app ON gymos.staff_device_epoch
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.staff_device_epoch TO gymos_app;

-- The only sign-in read path: a token digest resolves to the user it was issued
-- for, and only while the credential, its expiry and the current epoch agree.
-- SECURITY DEFINER so the caller never needs a broad grant, and it says nothing
-- about authority: the caller re-checks the club membership or the platform
-- admin row before it mints a session.
CREATE OR REPLACE FUNCTION gymos.staff_device_login(token_digest text)
RETURNS TABLE(user_id text, email text, client text, device_id text, version integer, expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = gymos, pg_temp AS $$
  SELECT d.user_id, d.email, d.client, d.device_id, d.version, d.expires_at
  FROM gymos.staff_device_credentials d
  LEFT JOIN gymos.staff_device_epoch e ON e.user_id = d.user_id
  WHERE d.token_hash = token_digest
    AND NOT d.revoked
    AND d.expires_at > now()
    AND d.version = COALESCE(e.version, 1)
$$;

GRANT EXECUTE ON FUNCTION gymos.staff_device_login(text) TO gymos_app;

-- "Sign out everywhere": every device of this user stops working, including any
-- row that is mid-flight. Returns the new epoch so the caller can answer with it.
CREATE OR REPLACE FUNCTION gymos.staff_device_sign_out_everywhere(target_user text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = gymos, pg_temp AS $$
DECLARE next_version integer;
BEGIN
  INSERT INTO gymos.staff_device_epoch(user_id, version)
    VALUES (target_user, 2)
  ON CONFLICT (user_id) DO UPDATE
    SET version = gymos.staff_device_epoch.version + 1, updated_at = now()
  RETURNING version INTO next_version;
  UPDATE gymos.staff_device_credentials
    SET revoked = true
    WHERE user_id = target_user AND NOT revoked;
  RETURN next_version;
END;
$$;

GRANT EXECUTE ON FUNCTION gymos.staff_device_sign_out_everywhere(text) TO gymos_app;
