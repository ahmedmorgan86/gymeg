-- Member phone sign-in: a code sent on the club's own line, and the code alone
-- is the credential at that door. The PIN door stays (a club whose line dies
-- must still have a door); this is a second, parallel door.
--
-- Nothing here creates a Supabase auth user. Member sessions already live in
-- gymos.member_code_sessions, so the code path mints the same session and the
-- per-gym isolation is unchanged.
--
-- The app never touches member_login_codes directly: FORCE RLS with no policy
-- means only the SECURITY DEFINER functions below can read or write it.

CREATE TABLE gymos.member_login_codes (
 code_hash text PRIMARY KEY CHECK(code_hash ~ '^[a-f0-9]{64}$'),
 phone_hash text NOT NULL CHECK(phone_hash ~ '^[a-f0-9]{64}$'),
 owner_id text NOT NULL,
 member_id text NOT NULL,
 branch text NOT NULL,
 version integer NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 consumed_at timestamptz,
 FOREIGN KEY(owner_id,member_id) REFERENCES gymos.member_code_access(owner_id,member_id) ON DELETE CASCADE
);
CREATE INDEX member_login_codes_phone ON gymos.member_login_codes(phone_hash,created_at DESC);
CREATE INDEX member_login_codes_expiry ON gymos.member_login_codes(expires_at);
ALTER TABLE gymos.member_login_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.member_login_codes FORCE ROW LEVEL SECURITY;
REVOKE ALL ON gymos.member_login_codes FROM PUBLIC,anon,authenticated,gymos_app;

-- Which memberships sit behind a number, with no PIN involved. Same shape and
-- the same refusals as gymos.member_phone_login, minus the PIN match: this is
-- only used to decide where a code should go, never to open a session.
CREATE OR REPLACE FUNCTION gymos.member_phone_accounts(phone_digest text)
RETURNS TABLE(owner_id text,member_id text,branch text,version integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,gymos,extensions AS $$
BEGIN
 IF phone_digest IS NULL OR phone_digest !~ '^[a-f0-9]{64}$' THEN RETURN; END IF;
 RETURN QUERY SELECT a.owner_id,a.member_id,a.branch,a.version
 FROM gymos.member_code_access a
 WHERE a.phone_hash=phone_digest AND NOT a.revoked AND NOT a.inactive
 ORDER BY a.owner_id,a.branch,a.member_id LIMIT 21;
END $$;
REVOKE ALL ON FUNCTION gymos.member_phone_accounts(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.member_phone_accounts(text) TO gymos_app;

-- One live code per send. Issued only for a membership that still exists, still
-- matches the phone it is being sent to, and is neither revoked nor inactive.
CREATE OR REPLACE FUNCTION gymos.member_login_code_issue(
 p_phone_hash text,p_code_hash text,p_owner text,p_member text,p_branch text,p_version integer,p_ttl interval
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos,extensions AS $$
BEGIN
 IF p_phone_hash IS NULL OR p_phone_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 IF p_code_hash IS NULL OR p_code_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 IF p_ttl IS NULL OR p_ttl<=interval '0' OR p_ttl>interval '30 minutes' THEN RETURN false; END IF;
 IF NOT EXISTS(
  SELECT 1 FROM gymos.member_code_access a
  WHERE a.owner_id=p_owner AND a.member_id=p_member AND a.branch=p_branch AND a.version=p_version
    AND a.phone_hash=p_phone_hash AND NOT a.revoked AND NOT a.inactive
 ) THEN RETURN false; END IF;
 DELETE FROM gymos.member_login_codes WHERE expires_at<now()-interval '1 hour';
 INSERT INTO gymos.member_login_codes(code_hash,phone_hash,owner_id,member_id,branch,version,expires_at)
 VALUES(p_code_hash,p_phone_hash,p_owner,p_member,p_branch,p_version,now()+p_ttl);
 RETURN true;
EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
REVOKE ALL ON FUNCTION gymos.member_login_code_issue(text,text,text,text,text,integer,interval) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.member_login_code_issue(text,text,text,text,text,integer,interval) TO gymos_app;

-- Verify one code for one phone. The newest live code for the phone is the only
-- one that can match, it is locked for the check, five wrong tries kill it, and
-- a correct code is consumed in the same statement that returns the membership.
CREATE OR REPLACE FUNCTION gymos.member_login_code_consume(p_phone_hash text,p_code_hash text)
RETURNS TABLE(owner_id text,member_id text,branch text,version integer,state text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos,extensions AS $$
DECLARE rec gymos.member_login_codes%ROWTYPE;
BEGIN
 IF p_phone_hash IS NULL OR p_phone_hash !~ '^[a-f0-9]{64}$' OR p_code_hash IS NULL OR p_code_hash !~ '^[a-f0-9]{64}$' THEN
  RETURN QUERY SELECT NULL::text,NULL::text,NULL::text,NULL::integer,'none'::text; RETURN;
 END IF;
 SELECT * INTO rec FROM gymos.member_login_codes c
  WHERE c.phone_hash=p_phone_hash AND c.consumed_at IS NULL
  ORDER BY c.created_at DESC LIMIT 1 FOR UPDATE;
 IF rec.code_hash IS NULL THEN
  RETURN QUERY SELECT NULL::text,NULL::text,NULL::text,NULL::integer,'none'::text; RETURN;
 END IF;
 IF rec.expires_at<=now() THEN
  RETURN QUERY SELECT NULL::text,NULL::text,NULL::text,NULL::integer,'expired'::text; RETURN;
 END IF;
 IF rec.attempts>=5 THEN
  RETURN QUERY SELECT NULL::text,NULL::text,NULL::text,NULL::integer,'locked'::text; RETURN;
 END IF;
 IF rec.code_hash<>p_code_hash THEN
  UPDATE gymos.member_login_codes SET attempts=attempts+1 WHERE code_hash=rec.code_hash;
  RETURN QUERY SELECT NULL::text,NULL::text,NULL::text,NULL::integer,'wrong'::text; RETURN;
 END IF;
 UPDATE gymos.member_login_codes SET consumed_at=now() WHERE code_hash=rec.code_hash;
 RETURN QUERY SELECT rec.owner_id,rec.member_id,rec.branch,rec.version,'ok'::text;
END $$;
REVOKE ALL ON FUNCTION gymos.member_login_code_consume(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.member_login_code_consume(text,text) TO gymos_app;

-- A resend inside the floor is refused here rather than by the caller, so two
-- racing requests cannot both win.
CREATE OR REPLACE FUNCTION gymos.member_login_code_recent(p_phone_hash text,p_window interval)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,gymos,extensions AS $$
BEGIN
 IF p_phone_hash IS NULL OR p_phone_hash !~ '^[a-f0-9]{64}$' THEN RETURN false; END IF;
 IF p_window IS NULL OR p_window<=interval '0' OR p_window>interval '1 hour' THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM gymos.member_login_codes c WHERE c.phone_hash=p_phone_hash AND c.created_at>now()-p_window);
END $$;
REVOKE ALL ON FUNCTION gymos.member_login_code_recent(text,interval) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.member_login_code_recent(text,interval) TO gymos_app;
