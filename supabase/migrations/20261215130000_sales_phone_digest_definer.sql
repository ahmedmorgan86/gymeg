-- The sales desk's digest must be callable by the runtime role.
--
-- phone_digest uses extensions.digest(), and gymos_app has no USAGE on the extensions schema, so
-- every insert that computes a phone hash failed with "permission denied for schema extensions" —
-- which is the 503 the desk returned on gymeg.com: the seed could not write a single contact.
-- SECURITY DEFINER with a pinned search_path keeps the call inside this function, the same shape
-- the two outbox triggers already use.

CREATE OR REPLACE FUNCTION gymos_sales.phone_digest(raw text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path = pg_catalog, gymos, gymos_sales AS $$
DECLARE d text; p text;
BEGIN
  IF raw IS NULL THEN RETURN NULL; END IF;
  d := regexp_replace(raw, '[\s().-]', '', 'g');
  IF d = '' THEN RETURN NULL; END IF;
  IF d LIKE '+%' THEN p := substr(d, 2);
  ELSIF d LIKE '00%' THEN p := substr(d, 3);
  ELSIF d LIKE '0%' THEN p := '20' || substr(d, 2);
  ELSE p := d;
  END IF;
  p := regexp_replace(p, '\D', '', 'g');
  IF p !~ '^[1-9][0-9]{7,14}$' THEN RETURN NULL; END IF;
  RETURN encode(extensions.digest(p, 'sha256'), 'hex');
END $$;
REVOKE ALL ON FUNCTION gymos_sales.phone_digest(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION gymos_sales.phone_digest(text) TO gymos_app;
