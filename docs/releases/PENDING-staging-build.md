# GymEG staging (agent-owned Supabase) - build notes

Project: gymeg-staging, ref braehweppnziimymyqds, org "GymEG Staging", Central EU (Frankfurt) eu-central-1, Free/Nano.
Account: agent-owned (u3casd@mail.instinct.com). Ahmed can be added as a member later.
Connection used for admin work: session pooler aws-0-eu-central-1.pooler.supabase.com:5432 as postgres.

## Prerequisites applied by hand (the chain assumes them, it does not create them)
Roles created with NOLOGIN, no superuser, no bypassrls: anon, authenticated, gymos_app, migration_runner.
Source: .github/workflows/postgres-cron.yml creates the same roles on its own fixture.

## Deviation: 20261122030000_invoice_allocation_refs.sql
Reason: the file creates role gymos_refs_maint and then runs
  ALTER FUNCTION gymos.invoice_allocation_refs_sync() OWNER TO gymos_refs_maint;
  ALTER FUNCTION gymos.invoice_allocation_refs_truncate() OWNER TO gymos_refs_maint;
  ALTER FUNCTION gymos.invoice_allocation_refs_epoch() OWNER TO gymos_refs_maint;
  ALTER FUNCTION gymos.invoice_allocation_refs_epoch_truncate() OWNER TO gymos_refs_maint;
Changing a function's owner requires the runner to be a member of the target role, and the same
migration refuses any membership on gymos_refs_maint ("has role memberships (member or granted);
refusing to use it"). A new Supabase project's postgres is not superuser (rolsuper=false,
rolcreaterole=true), so the transfer fails: 'must be able to SET ROLE "gymos_refs_maint"'.

How it was handled on staging: scripts/staging-migrate.local.mjs (untracked, staging only) supplies a
readSql override that comments out exactly those four ALTER ... OWNER TO lines and leaves every other
line of the file untouched. The ledger records the migration under its own name, so staging's
schema_migrations matches the 60 files 1:1.
Effect: those four trigger functions are owned by postgres on staging instead of gymos_refs_maint.
Nothing was edited in the committed migration and nothing was pushed.

## State
60/60 migrations applied, ledger verified, 63 tables in schema gymos, no member data.
Next: synthetic seed (scripts/seed-complete-demo.mjs), separation proof, Vercel preview env, keep-alive cron.

## Club creation (accepted by main, 8:00pm)
The seeded club row was NOT created through the app's registration UI. scripts/seed-complete-demo.mjs
refuses to create a club and only grows an existing one ("Test club not found"), and a UI sign-up needs
a browser session. So the row was bootstrapped with the repo's own code: emptyState() from
app/lib/domain.ts plus seedNewClubDefaults() from app/lib/club-defaults.ts, the same two functions the
app's club-creation path calls, then scripts/seed-complete-demo.mjs --confirm-test-club.
Club: staging-demo-club, "نادي اختبار تجريبي staging", 11 synthetic members, 35 visits, 19 invoices,
17 payments, 168 events.

## Separation proof (8:23pm)
Local app from /tmp/g4 with only staging configured (DATABASE_URL + NEXT_PUBLIC_SUPABASE_URL = staging):
/api/health -> {"status":"ready","provider":"postgres"}. A write through the app data layer created
entity proof-1796753950599 in staging; the staging SQL editor shows that row; production read after the
write: 0 payments, 2 invoices, 2 members, 0 announcements, no proof id.
Screenshot: /downloads/cloud-browser-20261208-182246.png

## Keep-alive (8:23pm)
pg_cron job "staging-keepalive", jobid 6, "17 3 * * *", select 1, active.

## Preview env var (blocked 8:26pm)
Vercel rejects a branch-scoped variable when the branch is not in the connected Git repo:
Branch "batch-2026-12-08" not found in the connected Git repository. Nothing saved. A DATABASE_URL
already exists scoped to Preview, so previews today read whatever that holds.

## Production drift (read-only, 8:23pm)
Production aynycpumwcopbnkbkqhr vs staging: 61/63 tables, 434/440 columns, 59/61 functions, 37/37 triggers,
0 objects only on production. Only on staging: schema_migrations, whatsapp_scan_cursor (+4 columns, 1 policy),
cron_install_disabled, invoice_alloc_keys. Production has no migration ledger at all.
Release steps written up in docs/releases/PENDING-production-baseline.md (untracked).

## Payments report: degrade instead of 500 (8:29pm, commit 3a1255a, batch now 41 commits)
app/lib/report-payments-page.ts catches only 42883 (undefined function) around REPORT_CAND_SQL: the payment
rows, member names and totals still return with an empty invoice list; any other error is rethrown.
Regression test in tests/report-payments.test.mjs renames the function on a real PostgreSQL fixture and
asserts the same payment ids come back with no invoice detail. tsc clean, eslint 0 errors (8 pre-existing
warnings in that test file). Not pushed.

Staging proof (staging-demo-club, 17 payments: 7 in main, 10 in sample-full-branch):
- report on main: status ok, 7 rows; on sample-full-branch: status ok, 10 rows.
- with gymos.invoice_alloc_keys renamed away: status ok, same 7 / same 10 ids, no 500. Function renamed
  back and confirmed present (pg_proc count 1) after each run.
- Caveat: no row carried invoice allocation detail in either branch, before or after. The seeded invoices
  allocate nothing that the report's key set matches, and the refs readiness path
  (invoice_allocation_refs_complete) is never marked complete for the seeded club. So the degrade path is
  proven (no 500, same rows), the allocation detail difference is not demonstrable on this data.
