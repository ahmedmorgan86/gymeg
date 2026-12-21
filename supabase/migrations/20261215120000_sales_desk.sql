-- Sales desk for the gym outreach: lead capture and a bounded follow-up cadence.
-- Its own schema, so a club-scoped request (app.gym_owner only) cannot read a sales row.
-- Scope is branch = 'sales' on one tenant's WhatsApp session; see docs/sales-desk-spec.md.

CREATE SCHEMA IF NOT EXISTS gymos_sales;
REVOKE ALL ON SCHEMA gymos_sales FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA gymos_sales TO gymos_app;

-- The population: only numbers a send record proves were messaged. Never widened by the feature.
CREATE TABLE IF NOT EXISTS gymos_sales.sales_contacts (
  owner_id text NOT NULL,
  id text NOT NULL,
  gym_name text NOT NULL,
  phone_e164 text NOT NULL,
  phone_hash text NOT NULL,
  state text NOT NULL DEFAULT 'active' CHECK (state IN ('active','replied','declined','signed_up','stopped')),
  seeded_positions int NOT NULL DEFAULT 0 CHECK (seeded_positions BETWEEN 0 AND 3),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, phone_hash)
);

-- Every message that has gone, or is committed to go, to a contact. This table alone carries the
-- bound: there is no position 4, so a fourth message is impossible in the database.
CREATE TABLE IF NOT EXISTS gymos_sales.sales_sends (
  owner_id text NOT NULL,
  id text NOT NULL,
  contact_id text NOT NULL,
  position int NOT NULL CHECK (position BETWEEN 1 AND 3),
  kind text NOT NULL CHECK (kind IN ('original','followup','final')),
  channel text NOT NULL CHECK (channel IN ('browser','wppconnect')),
  seeded boolean NOT NULL DEFAULT false,
  outbox_id text,
  sent_at timestamptz,
  evidence text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, contact_id, position)
);
CREATE INDEX IF NOT EXISTS sales_sends_outbox ON gymos_sales.sales_sends(owner_id, outbox_id);

CREATE TABLE IF NOT EXISTS gymos_sales.sales_leads (
  owner_id text NOT NULL,
  id text NOT NULL,
  contact_id text NOT NULL,
  phone_hash text NOT NULL,
  display_phone text NOT NULL,
  contact_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','replied','interested','not_interested','signed_up')),
  unread_count int NOT NULL DEFAULT 0,
  first_message_at timestamptz NOT NULL,
  last_message_at timestamptz NOT NULL,
  last_body_preview text NOT NULL DEFAULT '',
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, phone_hash)
);

CREATE TABLE IF NOT EXISTS gymos_sales.sales_messages (
  owner_id text NOT NULL,
  id text NOT NULL,
  lead_id text NOT NULL,
  direction text NOT NULL CHECK (direction IN ('inbound','outbound')),
  provider_message_id text,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id)
);
-- A partial predicate is not valid inside a table constraint, so this is its own statement.
CREATE UNIQUE INDEX IF NOT EXISTS sales_messages_provider_dedup
  ON gymos_sales.sales_messages (owner_id, provider_message_id)
  WHERE provider_message_id IS NOT NULL;

-- Content-free count of what the desk dropped, so "quiet" can be told apart from "blind".
CREATE TABLE IF NOT EXISTS gymos_sales.sales_ignored (
  owner_id text NOT NULL,
  day date NOT NULL,
  ignored int NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_id, day)
);

CREATE TABLE IF NOT EXISTS gymos_sales.sales_settings (
  owner_id text PRIMARY KEY,
  tenant_id text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  activated_at timestamptz,
  paused_reason text NOT NULL DEFAULT '',
  daily_cap int NOT NULL DEFAULT 20 CHECK (daily_cap BETWEEN 1 AND 100),
  last_tick_at timestamptz
);

ALTER TABLE gymos_sales.sales_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_contacts FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_sends ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_sends FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_leads FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_ignored ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_ignored FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_sales.sales_settings FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA gymos_sales FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA gymos_sales TO gymos_app;

-- The setting carries the owner id itself, not a bare flag: a request scoped to another owner
-- matches no row even if some future code sets it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sales_contacts','sales_sends','sales_leads','sales_messages','sales_ignored','sales_settings'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS sales_scope ON gymos_sales.%I', t);
    EXECUTE format(
      'CREATE POLICY sales_scope ON gymos_sales.%I TO gymos_app '
      'USING (current_setting(''app.sales_scope'', true) = owner_id OR current_setting(''app.messaging_worker'', true) = ''1'') '
      'WITH CHECK (current_setting(''app.sales_scope'', true) = owner_id OR current_setting(''app.messaging_worker'', true) = ''1'')',
      t);
  END LOOP;
END $$;

-- The desk belongs to the one club whose WhatsApp infrastructure carries it. Resolved from the
-- session rows rather than guessed, and pinned into sales_settings on first setup. If more than one
-- club ever has a wppconnect session, this returns NULL and the desk refuses instead of picking one.
CREATE OR REPLACE FUNCTION gymos_sales.scope_owner()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, gymos, gymos_sales AS $$
  SELECT CASE WHEN count(*) = 1 THEN min(owner_id) END
    FROM (SELECT owner_id FROM gymos.whatsapp_provider_connections
           WHERE provider = 'wppconnect' AND branch = 'main'
           GROUP BY owner_id) g
$$;
REVOKE ALL ON FUNCTION gymos_sales.scope_owner() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION gymos_sales.scope_owner() TO gymos_app;

-- Reproduces app/lib/whatsapp.ts whatsappPhone exactly, then hashes the digits with no salt, which
-- is what whatsappPhoneDigest does (app/lib/whatsapp-server.ts). Note: no leading '+'.
CREATE OR REPLACE FUNCTION gymos_sales.phone_digest(raw text)
RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$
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

-- 1. Allowlist: a sales outbox row may only point at an active seeded gym. Fires on insert and on
--    an update of the payload or the branch, because an insert-only trigger lets a later update
--    repoint a message at any number.
CREATE OR REPLACE FUNCTION gymos_sales.outbox_allowlist()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, gymos, gymos_sales AS $$
DECLARE h text;
BEGIN
  IF NEW.branch IS DISTINCT FROM 'sales' THEN RETURN NEW; END IF;
  h := gymos_sales.phone_digest(NEW.payload->>'to');
  IF h IS NULL OR NOT EXISTS (
    SELECT 1 FROM gymos_sales.sales_contacts c
    WHERE c.owner_id = NEW.owner_id AND c.phone_hash = h AND c.state = 'active'
  ) THEN
    RAISE EXCEPTION 'sales_outbox_not_allowlisted' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS whatsapp_outbox_sales_allowlist ON gymos.whatsapp_outbox;
CREATE TRIGGER whatsapp_outbox_sales_allowlist
  BEFORE INSERT OR UPDATE OF payload, branch ON gymos.whatsapp_outbox
  FOR EACH ROW EXECUTE FUNCTION gymos_sales.outbox_allowlist();

-- 2. Receipt: the moment a sales row is reported sent, the send is dated. Without this nothing ever
--    writes sent_at and every send would look unconfirmed.
CREATE OR REPLACE FUNCTION gymos_sales.outbox_receipt()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, gymos, gymos_sales AS $$
BEGIN
  IF NEW.branch = 'sales' AND NEW.status = 'sent' AND OLD.status IS DISTINCT FROM 'sent' THEN
    UPDATE gymos_sales.sales_sends
       SET sent_at = COALESCE(sent_at, now())
     WHERE owner_id = NEW.owner_id AND outbox_id = NEW.id;
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS whatsapp_outbox_sales_receipt ON gymos.whatsapp_outbox;
CREATE TRIGGER whatsapp_outbox_sales_receipt
  AFTER UPDATE ON gymos.whatsapp_outbox
  FOR EACH ROW EXECUTE FUNCTION gymos_sales.outbox_receipt();

-- The panel's two list reads: leads newest-first, and a lead's thread newest-first.
CREATE INDEX IF NOT EXISTS sales_leads_recent ON gymos_sales.sales_leads(owner_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS sales_messages_lead ON gymos_sales.sales_messages(owner_id, lead_id, created_at DESC);
