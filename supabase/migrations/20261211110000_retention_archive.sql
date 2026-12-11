SET lock_timeout='5s';

-- Retention archive for the two tables that carry the free-tier weight.
-- A row is moved, never deleted: it leaves the hot table in the same transaction
-- that writes it here, and restore puts it back. Nothing is dropped.
CREATE TABLE IF NOT EXISTS gymos.workspace_events_archive (
  id text NOT NULL,owner_id text NOT NULL,tenant_id text NOT NULL,revision integer NOT NULL,
  event_type text NOT NULL,collection text,entity_id text,branch text,operation text,
  payload jsonb,actor text,created_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,id)
);
CREATE INDEX IF NOT EXISTS workspace_events_archive_scope ON gymos.workspace_events_archive(owner_id,created_at,id);
ALTER TABLE gymos.workspace_events_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.workspace_events_archive FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS workspace_events_archive_scope ON gymos.workspace_events_archive;
CREATE POLICY workspace_events_archive_scope ON gymos.workspace_events_archive TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true))
  WITH CHECK(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.workspace_events_archive FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON gymos.workspace_events_archive TO gymos_app;

CREATE TABLE IF NOT EXISTS gymos.whatsapp_messages_archive (
  owner_id text NOT NULL,id text NOT NULL,inbox_id text NOT NULL,branch text NOT NULL,
  direction text NOT NULL,provider text NOT NULL,provider_message_id text,body text NOT NULL,
  media_type text,media_url text,status text NOT NULL,error_code text,
  created_at timestamptz NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,id)
);
CREATE INDEX IF NOT EXISTS whatsapp_messages_archive_scope ON gymos.whatsapp_messages_archive(owner_id,created_at,id);
ALTER TABLE gymos.whatsapp_messages_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.whatsapp_messages_archive FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS whatsapp_messages_archive_scope ON gymos.whatsapp_messages_archive;
CREATE POLICY whatsapp_messages_archive_scope ON gymos.whatsapp_messages_archive TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true))
  WITH CHECK(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.whatsapp_messages_archive FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON gymos.whatsapp_messages_archive TO gymos_app;

-- Visits and invoices use the same mechanism through the entity archive, so the
-- two collections stay bounded as clubs age without a second design.
CREATE TABLE IF NOT EXISTS gymos.gym_entities_archive (
  owner_id text NOT NULL,collection text NOT NULL,entity_id text NOT NULL,
  position integer,branch text,payload jsonb NOT NULL,
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id,collection,entity_id)
);
CREATE INDEX IF NOT EXISTS gym_entities_archive_scope ON gymos.gym_entities_archive(owner_id,collection,entity_id);
ALTER TABLE gymos.gym_entities_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_entities_archive FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS gym_entities_archive_scope ON gymos.gym_entities_archive;
CREATE POLICY gym_entities_archive_scope ON gymos.gym_entities_archive TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true))
  WITH CHECK(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.gym_entities_archive FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON gymos.gym_entities_archive TO gymos_app;
