-- gymos.tenants.id is text, and every other table that points at a tenant stores text.
-- These two were created with tenant_id uuid, which worked only because the ids happen to
-- be uuid-shaped. A tenant id that is not a uuid fails the insert with 22P02, and every
-- comparison against tenants.id needs an explicit cast - the end-of-subscription alert was
-- broken on 17 Dec 2026 for exactly that reason, and was only fixed by casting t.id::uuid
-- at the call site.
--
-- Order matters: run this migration before the code that drops those casts. The other way
-- round breaks both queries with "operator does not exist: uuid = text" again.
--
-- The primary keys survive: (tenant_id, days, sent_on) and (tenant_id, ends_at) are
-- unaffected by the column type change, and the existing values are uuid text already.
ALTER TABLE IF EXISTS gymos.licence_reminders
  ALTER COLUMN tenant_id TYPE text USING tenant_id::text;

ALTER TABLE IF EXISTS gymos.subscription_end_alerts
  ALTER COLUMN tenant_id TYPE text USING tenant_id::text;
