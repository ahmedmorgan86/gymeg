-- Failover write queue and its replay ledger.
--
-- The queue lives in the mirror database, because the mirror is the copy that is still
-- reachable while the primary is not. The ledger lives in the primary: a unit claims its id
-- there in the same transaction that applies it, which is what makes a replay happen
-- exactly once even if the process dies between COMMIT and marking the queue row applied.
--
-- Both tables exist in both databases (the mirror is a copy of the primary), and neither is
-- ever read by the app's own data paths. RLS is on with no policy: only the service role,
-- which bypasses RLS, can see them, so nothing here is reachable through PostgREST.
CREATE TABLE IF NOT EXISTS gymos.failover_write_queue(
  id uuid PRIMARY KEY,
  seq bigserial UNIQUE,
  owner_id text NOT NULL,
  unit text NOT NULL,
  statements jsonb NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','applied','failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz
);
ALTER TABLE gymos.failover_write_queue ENABLE ROW LEVEL SECURITY;
-- The drain reads pending units in order and nothing else; a partial index keeps that read
-- off the applied history, which is the part that grows.
CREATE INDEX IF NOT EXISTS failover_write_queue_pending ON gymos.failover_write_queue(seq) WHERE state='pending';
CREATE INDEX IF NOT EXISTS failover_write_queue_owner ON gymos.failover_write_queue(owner_id,created_at);

CREATE TABLE IF NOT EXISTS gymos.failover_applied(
  unit_id uuid PRIMARY KEY,
  owner_id text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE gymos.failover_applied ENABLE ROW LEVEL SECURITY;
