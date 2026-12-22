CREATE SCHEMA IF NOT EXISTS gymos;
REVOKE ALL ON SCHEMA gymos FROM PUBLIC,anon,authenticated;
CREATE TABLE IF NOT EXISTS gymos.gym_states(user_id text PRIMARY KEY,payload text NOT NULL,revision integer NOT NULL DEFAULT 0,updated_at text NOT NULL);
CREATE TABLE IF NOT EXISTS gymos.gym_access(owner_id text NOT NULL,user_id text NOT NULL,name text NOT NULL,role text NOT NULL CHECK(role IN ('manager','reception','coach')),branches text NOT NULL,revoked integer NOT NULL DEFAULT 0,PRIMARY KEY(owner_id,user_id));
CREATE TABLE IF NOT EXISTS gymos.gym_invites(token_hash text PRIMARY KEY,owner_id text NOT NULL,role text NOT NULL CHECK(role IN ('manager','reception','coach')),branches text NOT NULL,expires_at text NOT NULL,claimed_by text);
CREATE TABLE IF NOT EXISTS gymos.gym_recovery(id text PRIMARY KEY,owner_id text NOT NULL,payload text NOT NULL,created_at text NOT NULL);
CREATE INDEX IF NOT EXISTS gym_recovery_owner_date ON gymos.gym_recovery(owner_id,created_at DESC);

ALTER TABLE gymos.gym_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_states FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_access FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_invites FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_recovery ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.gym_recovery FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA gymos FROM PUBLIC,anon,authenticated;

GRANT USAGE ON SCHEMA gymos TO gymos_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA gymos TO gymos_app;
-- The state row IS the club, and the blanket DELETE above is taken back for that one table - but not
-- here. The grant is removed by 20261222190000_revoke_delete_gym_states.sql, on purpose: that file
-- runs after the release that calls gymos.delete_club_state, so no deploy window leaves code
-- deleting through a grant that is already gone. This file runs before it, so a bootstrap from the
-- base files alone still carries the old grant, exactly like the old application.
DROP POLICY IF EXISTS server_access ON gymos.gym_states;
DROP POLICY IF EXISTS partition_runtime ON gymos.gym_states;
CREATE POLICY partition_runtime ON gymos.gym_states TO gymos_app USING(user_id=current_setting('app.gym_owner',true)) WITH CHECK(user_id=current_setting('app.gym_owner',true));
-- The messaging worker reads the settings row under its own session setting on the same
-- gymos_app connection. SELECT only: DELETE is governed by USING alone, so widening the owner
-- policy would have made every club's row deletable from a worker session.
DROP POLICY IF EXISTS worker_read ON gymos.gym_states;
CREATE POLICY worker_read ON gymos.gym_states FOR SELECT TO gymos_app USING(current_setting('app.messaging_worker',true)='1');
DROP POLICY IF EXISTS server_access ON gymos.gym_access;
DROP POLICY IF EXISTS partition_runtime ON gymos.gym_access;
CREATE POLICY partition_runtime ON gymos.gym_access TO gymos_app USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));
DROP POLICY IF EXISTS server_access ON gymos.gym_recovery;
DROP POLICY IF EXISTS partition_runtime ON gymos.gym_recovery;
CREATE POLICY partition_runtime ON gymos.gym_recovery TO gymos_app USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));
DROP POLICY IF EXISTS server_access ON gymos.gym_invites;
DROP POLICY IF EXISTS partition_runtime ON gymos.gym_invites;
DROP POLICY IF EXISTS invitation_read ON gymos.gym_invites;
DROP POLICY IF EXISTS invitation_write ON gymos.gym_invites;
CREATE POLICY invitation_read ON gymos.gym_invites FOR SELECT TO gymos_app USING(owner_id=current_setting('app.gym_owner',true) OR token_hash=current_setting('app.invite_token',true));
CREATE POLICY invitation_write ON gymos.gym_invites FOR ALL TO gymos_app USING(owner_id=current_setting('app.gym_owner',true)) WITH CHECK(owner_id=current_setting('app.gym_owner',true));

-- One row per "this club's subscription ended" alert that reached the platform owner, keyed
-- by the club and the exact end date so a reactivation and a second expiry alert again.
CREATE TABLE IF NOT EXISTS gymos.subscription_end_alerts (
  tenant_id uuid NOT NULL,
  ends_at timestamptz NOT NULL,
  alerted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, ends_at)
);
GRANT SELECT, INSERT ON gymos.subscription_end_alerts TO gymos_app;
