-- Which notifications a staff member has read, held on the server so reading on one
-- device clears the badge on the others. Additive only: this table is new and nothing
-- that already exists is altered.
CREATE TABLE IF NOT EXISTS gymos.notification_reads (
  owner_id text NOT NULL,
  user_id text NOT NULL,
  branch text NOT NULL DEFAULT '',
  notice_id text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(owner_id, user_id, branch, notice_id)
);
CREATE INDEX IF NOT EXISTS notification_reads_recent ON gymos.notification_reads(owner_id, user_id, branch, read_at DESC);
ALTER TABLE gymos.notification_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.notification_reads FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_reads_scope ON gymos.notification_reads;
CREATE POLICY notification_reads_scope ON gymos.notification_reads TO gymos_app
  USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.notification_reads FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON gymos.notification_reads TO gymos_app;
