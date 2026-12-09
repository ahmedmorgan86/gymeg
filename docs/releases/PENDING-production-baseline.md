# Pending release steps (production baseline, preview wiring)

Not committed. Draft for review; the batch is frozen.

## 1. Production schema baseline (must happen before this batch ships)

### Evidence (read-only, 2026-12-08)
Production project `aynycpumwcopbnkbkqhr` (host `aws-0-eu-central-1.pooler.supabase.com`) has no
`gymos.schema_migrations` table at all, so nothing there records which of the 60 files in
`supabase/migrations` ran. It was never built by `npm run db:migrate`.

Schema drift against the staging project `braehweppnziimymyqds` (same read-only queries on both):

| Object | Production | Staging |
| --- | --- | --- |
| tables in `gymos` | 61 | 63 |
| columns | 434 | 440 |
| functions | 59 | 61 |
| triggers | 37 | 37 |

Only on staging: `schema_migrations` (the ledger), `whatsapp_scan_cursor` (table, 4 columns, 1 policy),
`cron_install_disabled(text,text,text)`, `invoice_alloc_keys(text,jsonb)`.
Only on production: nothing. Direction of drift is one way.

### Live consequences
- `app/lib/report-payments-page.ts` calls `gymos.invoice_alloc_keys`. Production lacks it. Confirmed on
  production: `GET /api/workspace/report-payments?branch=main&from=2026-01-01&to=2026-12-31` answered
  200 `{"status":"ok","version":"727","rows":[],"next":null}` only because that club has 0 payments, and
  the query runs only when a page has payment ids. The first club with a payment in range would have got
  500 `{"error":"server"}`. The batch now degrades instead of failing (commit 3a1255a).
- `app/lib/whatsapp-demand-run.ts:13` throws `WhatsAppDeferred('cursor-migration')` when
  `gymos.whatsapp_scan_cursor` is absent, so demand-mode WhatsApp scanning silently defers on production.
- `cron_install_disabled` has no reference in app or scripts; dormant.

### Required steps, each with its own verification
1. Create the ledger on production: `gymos.schema_migrations(name text primary key, applied_at timestamptz not null default now())`.
2. Baseline it: one row per migration file whose objects are actually present, verified object by object.
   Anything not verifiable stays out of the ledger.
3. Apply the genuinely missing objects: `whatsapp_scan_cursor` (+ its policy), `invoice_alloc_keys`,
   `cron_install_disabled`. For `invoice_alloc_keys`, also confirm its trigger functions and the
   `invoice_allocation_refs` readiness path exist, since the report only gets allocation detail once
   that state is marked complete.
4. Verify after, with output recorded, not a claim:
   - `select count(*) from gymos.schema_migrations` matches the baselined set.
   - the payments report on a club that has payments returns rows instead of 500.
   - a demand-mode WhatsApp run advances a `whatsapp_scan_cursor` row.

## 2. Preview environment variable (after Ahmed says انشر)

Current state: a `DATABASE_URL` already exists scoped to the Preview environment, so every preview that
deploys reads whatever that holds (presumably production). A branch-scoped variable for the staging
branch cannot be saved while the branch is absent from GitHub:
`Branch "batch-2026-12-08" not found in the connected Git repository.`

When the freeze lifts:
1. Push the staging branch.
2. Add `DATABASE_URL` = the staging session-pooler URL, scoped to Preview + that branch only.
3. Verify by opening the branch's preview URL and reading a row that exists only in staging
   (e.g. `proof-1796753950599` in `gymos.gym_entities`).
Do not repoint the existing Preview-scoped variable: that silently moves every existing preview onto
staging data.
