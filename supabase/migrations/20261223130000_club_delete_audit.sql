-- 23 December 2026: a club that is deleted leaves no trace in gymos.commercial_audit.
--
-- delete_club_state is the only production path that removes a state row, and it wrote nothing to
-- the audit: the only functions that do are start_public_trial and set_subscription_cancelled. So a
-- delete from a script or from SQL directly left neither a club.deleted row nor an actor nor a time.
-- The audit row is written here, inside the function, so it cannot be skipped by the caller.
--
-- The actor is read from app.actor - the same setting the audit's own INSERT policy compares
-- against - and falls back to the storage key, because a club's own delete runs as the club. The
-- details carry the key that was removed and how many state rows went with it.
--
-- The function also clears the gym_owner_version row it just bumped. gym_owner_version has no
-- foreign key to gym_states, and the state trigger only upserts, so every deleted club left an
-- orphan row behind for ever. The bump still happens first (the delete trigger fires), so a cache
-- holding the old token is invalidated before the row disappears.
CREATE OR REPLACE FUNCTION gymos.delete_club_state(storage_key text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE before_count integer; removed integer; remaining integer; actor text;
BEGIN
  IF storage_key IS NULL OR btrim(storage_key)='' THEN
    RAISE EXCEPTION 'delete_club_state: a storage key is required' USING ERRCODE='22023';
  END IF;
  IF current_setting('app.gym_owner', true) IS DISTINCT FROM storage_key THEN
    RAISE EXCEPTION 'delete_club_state: not acting for this club' USING ERRCODE='42501';
  END IF;
  actor := COALESCE(NULLIF(current_setting('app.actor', true),''), storage_key);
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
  -- The trigger on gym_states has just written a version row for this owner. Nothing else would
  -- ever remove it, so the delete removes it after the bump it caused.
  DELETE FROM gymos.gym_owner_version WHERE owner_id=storage_key;
  INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details)
  VALUES(gen_random_uuid()::text,actor,NULL,'club.deleted',
    jsonb_build_object('storageKey',storage_key,'stateRowsRemoved',removed));
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION gymos.delete_club_state(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.delete_club_state(text) TO gymos_app;
