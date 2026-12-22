-- gymos_app no longer holds DELETE on gymos.gym_states.
--
-- db/postgres.sql grants SELECT,INSERT,UPDATE,DELETE on every table in gymos to the runtime role.
-- On gym_states that grant is wrong in kind: the row IS the club - settings, community, every
-- non-collection key - so any connection that can set app.gym_owner can empty a club. The
-- messaging worker is that same gymos_app connection with a session setting
-- (app/api/cron/whatsapp-health/route.ts), which is why app.messaging_worker is not an identity.
--
-- Reading the code on 2026-12-22 found exactly one production path that deletes a state row: the
-- platform owner's club.delete in app/lib/commercial.ts, which walks 30 tables and ends on
-- gym_states. Every other path - member save, visit, settings, logo, backup, restore - reads or
-- UPDATEs the row, and the two INSERTs are bootstraps for a club that has no row yet
-- (app/lib/entity-store.ts:88 is the only UPDATE; app/lib/commercial.ts:88 and
-- app/lib/backup-v3.ts:102 are the INSERTs).
--
-- So the grant narrows to the one action that needs it, through a narrow definer function: the
-- same shape as gymos.cleanup_expired_backup_sections (20261122050000_backup_sections.sql), owned
-- by the migration administrator, EXECUTE granted to gymos_app and nothing else.
--
-- It returns the number of rows removed, so the caller can tell "deleted" from "there was nothing
-- there" and fail loudly. Before this, the delete ran inside a savepoint whose catch was empty: a
-- refused DELETE would have been swallowed, the club's data rows would have been deleted, the
-- state row would have stayed, and the platform owner would have been told the club was gone.

CREATE OR REPLACE FUNCTION gymos.delete_club_state(storage_key text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE before_count integer; removed integer; remaining integer;
BEGIN
  IF storage_key IS NULL OR btrim(storage_key)='' THEN
    RAISE EXCEPTION 'delete_club_state: a storage key is required' USING ERRCODE='22023';
  END IF;
  -- EXECUTE is granted to the role gymos_app, not to a session condition, so without this the
  -- function would delete any club's row for any connection running as that role - the messaging
  -- worker included. The caller has to be acting for the club it is deleting: club.delete sets
  -- app.gym_owner to the club's storage key before it gets here, and partition_runtime scopes every
  -- other statement the same way. This keeps the function inside that one partition.
  IF current_setting('app.gym_owner', true) IS DISTINCT FROM storage_key THEN
    RAISE EXCEPTION 'delete_club_state: not acting for this club' USING ERRCODE='42501';
  END IF;
  -- Count, delete, count again. The return value alone cannot tell "there was nothing there" from
  -- "the delete was refused": a club that was created and never opened has no state row at all, and
  -- its delete removes nothing and must still succeed. What must never pass is a row that survived,
  -- so that is what the function raises on - a refused or policy-hidden delete cannot come back as
  -- success, and a partial delete cannot either (22 December 2026).
  SELECT count(*) INTO before_count FROM gymos.gym_states WHERE user_id=storage_key;
  WITH gone AS (DELETE FROM gymos.gym_states WHERE user_id=storage_key RETURNING 1)
  SELECT count(*) INTO removed FROM gone;
  SELECT count(*) INTO remaining FROM gymos.gym_states WHERE user_id=storage_key;
  IF remaining > 0 THEN
    RAISE EXCEPTION 'delete_club_state: the state row is still there after the delete' USING ERRCODE='P0001';
  END IF;
  IF removed <> before_count THEN
    RAISE EXCEPTION 'delete_club_state: deleted % of % state rows', removed, before_count USING ERRCODE='P0001';
  END IF;
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION gymos.delete_club_state(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.delete_club_state(text) TO gymos_app;

-- The DELETE grant itself is not touched here: that is 20261222190000_revoke_delete_gym_states.sql,
-- and it is applied only after the application that calls this function is deployed. Splitting the
-- two means no deploy window can leave the old code deleting through a grant that is already gone
-- (its savepoint catch would swallow the refusal and leave a state row behind in silence).
