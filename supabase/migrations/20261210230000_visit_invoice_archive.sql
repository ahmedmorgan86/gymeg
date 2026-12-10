-- Visits and invoices leave the live workspace once they can no longer change a
-- balance, a quota, or a gate decision, and they go somewhere they can come back
-- from. Nothing is deleted: a row moves between two tables, both keyed by the
-- owner, and restore puts it back where it was.
SET lock_timeout='5s';
CREATE TABLE gymos.gym_record_archive (
 owner_id text NOT NULL,
 collection text NOT NULL CHECK(collection IN ('visits','invoices')),
 record_id text NOT NULL,
 day text NOT NULL,
 branch text NOT NULL,
 payload jsonb NOT NULL,
 archived_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,collection,record_id)
);
CREATE INDEX gym_record_archive_scope ON gymos.gym_record_archive(owner_id,collection,day,record_id);
ALTER TABLE gymos.gym_record_archive ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_record_archive FORCE ROW LEVEL SECURITY;
CREATE POLICY record_archive_read ON gymos.gym_record_archive FOR SELECT TO gymos_app USING(owner_id=current_setting('app.gym_owner',true));
CREATE POLICY record_archive_append ON gymos.gym_record_archive FOR INSERT TO gymos_app WITH CHECK(owner_id=current_setting('app.gym_owner',true));
CREATE POLICY record_archive_restore ON gymos.gym_record_archive FOR DELETE TO gymos_app USING(owner_id=current_setting('app.gym_owner',true));
REVOKE ALL ON gymos.gym_record_archive FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON gymos.gym_record_archive TO gymos_app;
