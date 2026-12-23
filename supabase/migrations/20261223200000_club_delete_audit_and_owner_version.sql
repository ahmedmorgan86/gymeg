-- A club deleted outside the application left no trace, and left a row behind.
--
-- Two holes, both in the same function, both invisible from the app path because the app happened to
-- cover for them (23 December 2026):
--
-- 1. The audit. `commercial_audit` is written by three functions - start_public_trial,
--    set_subscription_cancelled and now this one - and by the application's own club.delete. Nothing
--    in the database wrote a `club.deleted` row, and none of the eight triggers on gym_states writes
--    to that table either. So a club removed from a script or from SQL directly vanished with no
--    row, no actor and no time. The row is written here now, so the record exists whatever called
--    the delete, and the application no longer writes a second one.
--
-- 2. `gymos.gym_owner_version`. The AFTER DELETE trigger on gym_states upserts a row for the owner,
--    and the table has no foreign key to gym_states, so nothing in the database ever removes it. The
--    application swept it after the fact; a delete from anywhere else left it behind for ever. The
--    function removes it after the state row goes, which is the only place that can know it is an
--    orphan.
--
-- The signature does not change: the platform owner's confirmation note arrives in the session
-- setting app.delete_note, the same way app.actor and app.gym_owner arrive. A signature change would
-- have made this migration and the application a matched pair, and the whole point of the function is
-- that it works for callers the application does not know about.

CREATE OR REPLACE FUNCTION gymos.delete_club_state(storage_key text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE club_key text:=storage_key; before_count integer; removed integer; remaining integer;
  actor text; tenant text; club_name text; note text;
BEGIN
  IF club_key IS NULL OR btrim(club_key)='' THEN
    RAISE EXCEPTION 'delete_club_state: a storage key is required' USING ERRCODE='22023';
  END IF;
  -- EXECUTE is granted to the role gymos_app, not to a session condition, so without this the
  -- function would delete any club's row for any connection running as that role - the messaging
  -- worker included. The caller has to be acting for the club it is deleting: club.delete sets
  -- app.gym_owner to the club's storage key before it gets here, and partition_runtime scopes every
  -- other statement the same way. This keeps the function inside that one partition.
  IF current_setting('app.gym_owner', true) IS DISTINCT FROM club_key THEN
    RAISE EXCEPTION 'delete_club_state: not acting for this club' USING ERRCODE='42501';
  END IF;
  -- Read the club's name before the row is gone: the audit row is the last place it can be said.
  SELECT t.id, t.name INTO tenant, club_name FROM gymos.tenants t WHERE t.storage_key=club_key;
  -- Count, delete, count again. The return value alone cannot tell "there was nothing there" from
  -- "the delete was refused": a club that was created and never opened has no state row at all, and
  -- its delete removes nothing and must still succeed. What must never pass is a row that survived,
  -- so that is what the function raises on - a refused or policy-hidden delete cannot come back as
  -- success, and a partial delete cannot either (22 December 2026).
  SELECT count(*) INTO before_count FROM gymos.gym_states WHERE user_id=club_key;
  WITH gone AS (DELETE FROM gymos.gym_states WHERE user_id=club_key RETURNING 1)
  SELECT count(*) INTO removed FROM gone;
  SELECT count(*) INTO remaining FROM gymos.gym_states WHERE user_id=club_key;
  IF remaining > 0 THEN
    RAISE EXCEPTION 'delete_club_state: the state row is still there after the delete' USING ERRCODE='P0001';
  END IF;
  IF removed <> before_count THEN
    RAISE EXCEPTION 'delete_club_state: deleted % of % state rows', removed, before_count USING ERRCODE='P0001';
  END IF;
  -- The state row's AFTER DELETE trigger has just upserted a gym_owner_version row for this owner.
  -- Nothing else references it, so a club that is gone must take its version row with it.
  DELETE FROM gymos.gym_owner_version WHERE owner_id=club_key;
  -- Who did it. The application sets app.actor from the signed-in platform user; a direct SQL delete
  -- has no actor, and an anonymous row is worse than none, so the session's role is recorded instead
  -- of leaving it empty. set_config makes the row pass the audit_append policy, which asks for the
  -- same value the row carries.
  note:=nullif(current_setting('app.delete_note', true), '');
  actor:=nullif(current_setting('app.actor', true), '');
  IF actor IS NULL THEN
    actor:='role:'||session_user;
    PERFORM set_config('app.actor', actor, true);
  END IF;
  INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details)
  VALUES(gen_random_uuid()::text,actor,tenant,'club.deleted',
    jsonb_build_object('storage_key',club_key,'name',club_name,'note',note,'state_rows',removed));
  RETURN removed;
END $$;

REVOKE ALL ON FUNCTION gymos.delete_club_state(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.delete_club_state(text) TO gymos_app;
