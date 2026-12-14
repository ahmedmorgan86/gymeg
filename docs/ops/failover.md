# Failover: reading from the mirror, queueing writes

What happens to GymEG when the production Supabase database cannot be reached. Built on the
free mirror project described in `docs/ops/database-mirror.md`; no paid service, no plan
change.

Everything here is off unless `GYMOS_FAILOVER=1` and `GYMOS_FAILOVER_MIRROR_URL` is set, so
merging it does not change how gymeg.com behaves until it is switched on.

## What the app does when the primary is gone

| Request | Today (failover off) | With failover on |
| --- | --- | --- |
| Read (dashboard, member list, attendance view, public pages) | 503 | served from the mirror, up to 15 minutes stale |
| Write that registered a queue unit | 503 | stored in the mirror's queue, applied when the primary returns |
| Write that did not | 503 | 503 with `failoverReadOnly`, so the UI can say it was not saved |
| `/api/health` | 503 | 200 with `database: "read-only"` and `pendingWrites` |
| `/api/failover/status` | n/a | mode, queue depth, last connection error |

## How a read gets served

`withScope(owner, work)` in `app/lib/database.ts` is the one entry point every tenant query
goes through. It tries the primary first, exactly as before. When the primary throws a
connection error (SQLSTATE 08xxx/57P0x or a socket error), or when the breaker is already
open, the same callback runs against the mirror pool inside `BEGIN` + `SET TRANSACTION READ
ONLY` with `app.gym_owner` set, so RLS behaves the same.

The read-only transaction is the safety property: Postgres itself refuses any write there
with SQLSTATE 25006. A stale copy therefore cannot accept a change, even if a handler was
written assuming it could.

The breaker is per process: 15 s cooldown after the first failure, doubling to a minute.
When the cooldown expires the next request tries the primary again (half-open); a success
closes the breaker and starts a drain.

## How a write is queued and replayed

A write is queued only when its handler registers a **unit**: a named, ordered list of
statements that is safe to run later. `enqueueWrite(owner, unit, statements)` stores it in
`gymos.failover_write_queue` **in the mirror**, because the mirror is the copy that is still
reachable.

Replay (`drainWriteQueue`) runs the pending units oldest first, each in its own transaction
on the primary:

1. `INSERT INTO gymos.failover_applied(unit_id, owner_id) ... ON CONFLICT DO NOTHING
   RETURNING unit_id` — the claim.
2. If nothing came back, the unit already landed: mark it applied and skip it.
3. Otherwise set `app.gym_owner`, run the statements in order, `COMMIT`.
4. Mark the queue row applied.

Exactly once: the claim commits with the write, so a crash after `COMMIT` and before the
bookkeeping update replays nothing — the next pass sees the claim and only marks the row.

Order: the first unit that fails stops the drain and records `attempts` and `last_error` on
its row. A later unit never overtakes an earlier one that has not landed.

A drain is started automatically when the breaker closes, and can be run by hand with
`POST /api/failover/status` (cron secret). Both paths take an advisory lock, so two
instances cannot drain at once.

## What a handler has to do to be queueable

The statements must be self-contained: they must not depend on a value read before the
outage, and they must carry their own ids so that running them twice cannot create a second
row. The ledger makes the *replay* exactly once; it cannot make a non-idempotent statement
idempotent.

Handlers that have not been converted keep their current behaviour: during an outage they
fail with `failoverReadOnly` and nothing is lost, because nothing was written.

## Configuration

| Variable | Meaning |
| --- | --- |
| `GYMOS_FAILOVER` | `1` turns the path on. Unset means every request behaves as today. |
| `GYMOS_FAILOVER_MIRROR_URL` | Postgres URL of the mirror. Required when failover is on. |
| `GYMOS_FAILOVER_COOLDOWN_MS` | First cooldown after a failure (default 15000, doubles to 60000). |
| `GYMOS_FAILOVER_UNIT_MAX_BYTES` | Largest queued unit (default 256 KB). |

## Testing it

`tests/failover-queue.test.mjs` runs two real Postgres databases (PGlite) and proves:
ordered application, no duplicate when the process dies between commit and bookkeeping,
a failing unit stopping the drain, and the mirror refusing writes.

The outage itself is exercised by pointing `DATABASE_URL` at a closed port and
`GYMOS_FAILOVER_MIRROR_URL` at a real database, then running the app: reads answer,
`/api/health` reports read-only, writes queue, and restarting the primary drains them.

## Not done yet

- Only handlers that register a unit are queueable. Attendance check-in, payments and the
  workspace operation route are the ones that matter and are the next conversions.
- The client does not yet show "saved, waiting to be applied". Until it does, a queued write
  looks like an ordinary success to the user.
- The mirror is refreshed every 15 minutes, so a read during an outage can be that stale.
- Same vendor: a full Supabase outage takes both databases.

## Not routed yet

`db.batch(...)` and the owner-less `db.prepare(...).execute()` platform statements still go
straight to the primary: they are the platform's own bookkeeping, not club traffic.
