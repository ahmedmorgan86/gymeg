-- Failover write queue and its replay ledger.
--
-- Both tables live in schema gymos_failover, not gymos, and that is deliberate. The standby's
-- sync (schema gymos_sync in project kyhdnzstaogclofuacmc) manages every ordinary table in
-- schema gymos: assert_all_classified() refuses to pull when a gymos table has no tier in
-- gymos_sync.table_tiers, and pull() deletes from and re-inserts into every tiered table on
-- every refresh. A queue in schema gymos would either stop the sync or be wiped by it, and a
-- wiped queue is the one thing that must not happen. All three sync functions filter on
-- n.nspname='gymos' (or auth.users and auth.identities), so nothing in gymos_failover is
-- foreign-tabled, classified, deleted or copied, and pending units survive every refresh.
--
-- The queue is written in the standby, because the standby is the database that is still
-- reachable while the primary is not. The ledger is written on the primary: a unit records its
-- receipt there in the same transaction that applies it, which is what makes a replay happen
-- exactly once even if the process dies between COMMIT and marking the queue row applied.
--
-- The app connects as gymos_app, so both tables get what every other table in this database
-- gets: FORCE ROW LEVEL SECURITY, a policy, and an explicit GRANT. An earlier draft left RLS
-- on with no policy and no grant, which made the tables unreachable by the role the app
-- actually connects as; the tests missed it because they connected as the superuser, where RLS
-- and grants do not apply.
--
-- The drain is the one reader that must see units belonging to every club, so it declares
-- itself with app.failover_drain='1' inside its own transaction. Nothing else reads across
-- owners.

CREATE SCHEMA IF NOT EXISTS gymos_failover;
GRANT USAGE ON SCHEMA gymos_failover TO gymos_app;

CREATE TABLE IF NOT EXISTS gymos_failover.write_queue(
  id uuid PRIMARY KEY,
  seq bigserial UNIQUE,
  owner_id text NOT NULL,
  unit text NOT NULL,
  -- 'sql' units carry statements; 'operation' units carry the club operation envelope, which is
  -- replayed through the app's own state path. A whole state document could not be replayed:
  -- the state is versioned, so a captured document would conflict or overwrite later writes.
  kind text NOT NULL DEFAULT 'sql' CHECK (kind IN ('sql','operation','device')),
  statements jsonb,
  operation jsonb,
  -- The envelope's own facts live in columns, not only inside jsonb. The receipt is the dedupe
  -- key, the digest makes a repeated request id safe to compare, the actor is who did it, and
  -- the request clock is when it actually happened: applyOperation derives today, the visit
  -- day, the payment day, invoice due dates and the auto-exit from it, so a check-in at 23:50
  -- must not be replayed as 09:00 the next morning.
  request_id text,
  receipt_id text,
  digest text,
  actor_id text,
  requested_at timestamptz,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','claimed','applied','failed')),
  attempts integer NOT NULL DEFAULT 0,
  claimed_at timestamptz,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz,
  CONSTRAINT write_queue_envelope_complete CHECK(
    kind<>'operation' OR (operation IS NOT NULL AND request_id IS NOT NULL AND receipt_id IS NOT NULL
      AND digest IS NOT NULL AND actor_id IS NOT NULL AND requested_at IS NOT NULL)
  )
);
-- The drain reads the next ready unit and nothing else; a partial index keeps that read off the
-- applied history, which is the part that grows.
CREATE INDEX IF NOT EXISTS write_queue_ready ON gymos_failover.write_queue(next_attempt_at,seq)
  WHERE state IN ('pending','claimed');
CREATE INDEX IF NOT EXISTS write_queue_owner ON gymos_failover.write_queue(owner_id,created_at);

CREATE TABLE IF NOT EXISTS gymos_failover.applied(
  receipt_id text PRIMARY KEY,
  unit_id uuid NOT NULL UNIQUE,
  owner_id text NOT NULL,
  digest text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS applied_owner ON gymos_failover.applied(owner_id);

ALTER TABLE gymos_failover.write_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_failover.write_queue FORCE ROW LEVEL SECURITY;
ALTER TABLE gymos_failover.applied ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos_failover.applied FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS write_queue_owner ON gymos_failover.write_queue;
CREATE POLICY write_queue_owner ON gymos_failover.write_queue FOR ALL TO gymos_app
 USING(owner_id=current_setting('app.gym_owner',true))
 WITH CHECK(owner_id=current_setting('app.gym_owner',true));
DROP POLICY IF EXISTS write_queue_drain ON gymos_failover.write_queue;
CREATE POLICY write_queue_drain ON gymos_failover.write_queue FOR ALL TO gymos_app
 USING(current_setting('app.failover_drain',true)='1')
 WITH CHECK(current_setting('app.failover_drain',true)='1');

DROP POLICY IF EXISTS applied_owner ON gymos_failover.applied;
CREATE POLICY applied_owner ON gymos_failover.applied FOR ALL TO gymos_app
 USING(owner_id=current_setting('app.gym_owner',true))
 WITH CHECK(owner_id=current_setting('app.gym_owner',true));
DROP POLICY IF EXISTS applied_drain ON gymos_failover.applied;
CREATE POLICY applied_drain ON gymos_failover.applied FOR ALL TO gymos_app
 USING(current_setting('app.failover_drain',true)='1')
 WITH CHECK(current_setting('app.failover_drain',true)='1');

GRANT SELECT,INSERT,UPDATE,DELETE ON gymos_failover.write_queue TO gymos_app;
GRANT SELECT,INSERT,UPDATE ON gymos_failover.applied TO gymos_app;

-- The queue's own sequence has to be usable by the app role or an INSERT cannot take a value.
DO $$
DECLARE seq_name text;
BEGIN
  SELECT pg_get_serial_sequence('gymos_failover.write_queue','seq') INTO seq_name;
  IF seq_name IS NOT NULL THEN
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO gymos_app', seq_name);
  END IF;
END $$;
