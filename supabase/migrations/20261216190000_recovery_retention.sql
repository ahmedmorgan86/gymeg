-- Retention for pre-restore recovery snapshots.
--
-- Every restore copies the whole pre-restore workspace into gymos.gym_recovery,
-- and (when the restore carries a recovery id) copies every gym_photos row into
-- gymos.gym_recovery_photos. Nothing ever deleted those rows, so a club that
-- restores repeatedly grows the database without bound and the size signal stops
-- meaning anything.
--
-- Policy, decided by the owner on 2026-12-16:
--   * the newest snapshot is kept unconditionally;
--   * older snapshots are kept newest-first while their combined bytes (payload
--     plus that snapshot's photos) stay under max(2x the live workspace bytes,
--     32 MiB);
--   * a snapshot older than the age ceiling is removed unless it is the newest.
--
-- gym_recovery_photos has ON DELETE CASCADE from gym_recovery(id,owner_id), so
-- deleting a set takes its photos with it. Both tables are FORCE ROW LEVEL
-- SECURITY, so the runtime role cannot delete another tenant's rows: pruning is
-- a narrow definer function that is always scoped by the owner argument.
SET lock_timeout='5s';

CREATE OR REPLACE FUNCTION gymos.prune_recovery_sets(
  p_owner text,
  p_keep_id text,
  p_budget_bytes bigint,
  p_max_age_days integer
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE removed integer;
BEGIN
  IF p_owner IS NULL OR p_owner='' THEN RETURN 0; END IF;
  IF p_budget_bytes IS NULL OR p_budget_bytes<0 THEN p_budget_bytes:=0; END IF;
  IF p_max_age_days IS NULL OR p_max_age_days<1 THEN p_max_age_days:=90; END IF;
  WITH sets AS (
    SELECT r.id,
           r.created_at,
           COALESCE(octet_length(r.payload),0)::bigint
             + COALESCE((SELECT SUM(octet_length(p.content)+9)
                           FROM gymos.gym_recovery_photos p
                          WHERE p.owner_id=r.owner_id AND p.recovery_id=r.id),0)::bigint AS bytes,
           row_number() OVER (ORDER BY r.created_at DESC, r.id DESC) AS rn
      FROM gymos.gym_recovery r
     WHERE r.owner_id=p_owner
  ), ranked AS (
    SELECT id,
           created_at,
           SUM(bytes) OVER (ORDER BY rn ROWS UNBOUNDED PRECEDING) AS running,
           (rn=1 OR id=coalesce(p_keep_id,'')) AS always_keep
      FROM sets
  ), victims AS (
    SELECT id FROM ranked
     WHERE NOT always_keep
       AND (running>p_budget_bytes
            OR (created_at ~ '^\d{4}-\d{2}-\d{2}T'
                AND created_at::timestamptz < now()-make_interval(days=>p_max_age_days)))
  )
  DELETE FROM gymos.gym_recovery r
   USING victims v
   WHERE r.id=v.id AND r.owner_id=p_owner;
  GET DIAGNOSTICS removed=ROW_COUNT;
  RETURN removed;
END $$;
REVOKE ALL ON FUNCTION gymos.prune_recovery_sets(text,text,bigint,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.prune_recovery_sets(text,text,bigint,integer) TO gymos_app;

-- Age ceiling across every owner, for a snapshot that ages out between restores.
-- Same shape as cleanup_expired_backup_sections(): the newest set of each owner
-- is never touched, and a created_at that is not an ISO timestamp is never aged
-- out on a guess.
CREATE OR REPLACE FUNCTION gymos.cleanup_expired_recovery(p_max_age_days integer DEFAULT 90)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE removed integer;
BEGIN
  IF p_max_age_days IS NULL OR p_max_age_days<1 THEN p_max_age_days:=90; END IF;
  WITH ranked AS (
    SELECT id, owner_id, created_at,
           row_number() OVER (PARTITION BY owner_id ORDER BY created_at DESC, id DESC) AS rn
      FROM gymos.gym_recovery
  ), victims AS (
    SELECT id, owner_id FROM ranked
     WHERE rn>1
       AND created_at ~ '^\d{4}-\d{2}-\d{2}T'
       AND created_at::timestamptz < now()-make_interval(days=>p_max_age_days)
  )
  DELETE FROM gymos.gym_recovery r
   USING victims v
   WHERE r.id=v.id AND r.owner_id=v.owner_id;
  GET DIAGNOSTICS removed=ROW_COUNT;
  RETURN removed;
END $$;
REVOKE ALL ON FUNCTION gymos.cleanup_expired_recovery(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.cleanup_expired_recovery(integer) TO gymos_app;

-- Install the schedule on the same 15-minute cadence as the two sibling cleanups.
-- Installed disabled exactly like them: the in-transaction prune is the live
-- path, and this sweep is enabled by the operator when they enable the others.
DO $$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN RETURN; END IF;
  PERFORM gymos.cron_install_disabled('gymos-recovery-cleanup','*/15 * * * *','SELECT gymos.cleanup_expired_recovery(90)');
END $$;
