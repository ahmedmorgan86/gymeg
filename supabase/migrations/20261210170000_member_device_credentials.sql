-- Device-bound biometric sign-in.
--
-- One row per device a member enrolled from the app. Only the sha256 of the
-- device token is stored, so a database read cannot be replayed as a sign-in.
-- Each row is bound to the member_code_access version that was current when the
-- device enrolled: changing the PIN, revoking access or archiving the member
-- bumps that version and invalidates every device at once.
CREATE TABLE IF NOT EXISTS gymos.member_device_credentials (
  owner_id text NOT NULL,
  member_id text NOT NULL,
  token_hash text PRIMARY KEY,
  branch text,
  version integer NOT NULL,
  label text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS member_device_credentials_member
  ON gymos.member_device_credentials (owner_id, member_id) WHERE NOT revoked;

ALTER TABLE gymos.member_device_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.member_device_credentials FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS member_device_credentials_app ON gymos.member_device_credentials;
CREATE POLICY member_device_credentials_app ON gymos.member_device_credentials
  USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON gymos.member_device_credentials TO gymos_app;

-- The only sign-in read path: a token digest resolves to the member it was
-- issued for, and only while the credential, the access row and the version all
-- still agree. SECURITY DEFINER so the caller never needs a broad grant.
CREATE OR REPLACE FUNCTION gymos.member_device_login(token_digest text)
RETURNS TABLE(owner_id text, member_id text, branch text, version integer)
LANGUAGE sql SECURITY DEFINER SET search_path = gymos, pg_temp AS $$
  SELECT d.owner_id, d.member_id, d.branch, a.version
  FROM gymos.member_device_credentials d
  JOIN gymos.member_code_access a
    ON a.owner_id = d.owner_id AND a.member_id = d.member_id
  WHERE d.token_hash = token_digest
    AND NOT d.revoked
    AND NOT a.revoked
    AND NOT a.inactive
    AND a.version = d.version
$$;

GRANT EXECUTE ON FUNCTION gymos.member_device_login(text) TO gymos_app;
