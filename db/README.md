# Database files

**The production schema is the `gymos` schema, and it is defined across the SQL files in this
directory — not in `postgres.sql`.**

| File | Tables |
| --- | --- |
| `entities.sql` | `gym_entities`, `gym_photos`, `workspace_events`, `workspace_outbox` |
| `postgres.sql` | `gym_states`, `gym_access`, `gym_invites`, `gym_recovery`, `subscription_end_alerts` |
| `club-health.sql` | no table: the `club_health` view behind `/platform/health` |
| `access-events.sql` | `gym_access_events` |
| `gym-assets.sql` | `gym_assets` (the logo store, added 22 Dec 2026 after it was found on production and missing here) |

`postgres.sql` is a **relic of the Supabase era**: a small state store keyed by
`gym_states(user_id, payload text, revision)`. It is kept because the app still reads those
tables, but it does not describe the club database and it is **not the baseline for the schema
drift check**. Do not build an environment from it, and do not treat it as the source of truth
for what production has.

Two rules that came out of production incidents:

- **A table that exists on production but not in this directory is a defect.** Environments
  built from this directory then differ from production, and the difference surfaces months
  later as a storage bug. `gym_assets` was in that state.
- **A migration and the drift baseline are updated in the same pull request.** A new table
  without a baseline line is reported as drift on the next hourly check.
