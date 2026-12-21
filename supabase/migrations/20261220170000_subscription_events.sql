-- Subscription lifecycle batch 2: one append-only event per state transition
-- (trial started, payment submitted/approved/rejected, activated, renewed,
-- cancelled, suspended, resumed) so conversion and review time can be reported
-- without mining the audit log. Tenant ids are text in this schema.
CREATE TABLE IF NOT EXISTS gymos.subscription_events(
 id text PRIMARY KEY,
 tenant_id text NOT NULL REFERENCES gymos.tenants(id),
 kind text NOT NULL CHECK(kind IN('trial_started','activated','renewed','grace_started','locked','cancelled','suspended','resumed','payment_submitted','payment_approved','payment_rejected','refunded')),
 plan_id text,
 mode text,
 amount_minor bigint CHECK(amount_minor IS NULL OR amount_minor>=0),
 currency text,
 ends_at timestamptz,
 actor text,
 note text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscription_events_tenant_time ON gymos.subscription_events(tenant_id,created_at DESC);
CREATE INDEX IF NOT EXISTS subscription_events_kind_time ON gymos.subscription_events(kind,created_at DESC);

ALTER TABLE gymos.subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.subscription_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON gymos.subscription_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON gymos.subscription_events TO gymos_app;
REVOKE UPDATE,DELETE ON gymos.subscription_events FROM gymos_app;
DROP POLICY IF EXISTS subscription_events_read ON gymos.subscription_events;
DROP POLICY IF EXISTS subscription_events_append ON gymos.subscription_events;
-- The platform owner reads everything; a club reads its own events only.
CREATE POLICY subscription_events_read ON gymos.subscription_events FOR SELECT TO gymos_app
 USING(current_setting('app.platform',true)='1' OR tenant_id=current_setting('app.tenant',true));
CREATE POLICY subscription_events_append ON gymos.subscription_events FOR INSERT TO gymos_app
 WITH CHECK(actor=current_setting('app.actor',true)
   AND (current_setting('app.platform',true)='1' OR tenant_id=current_setting('app.tenant',true)));

-- Payment provider identity on the activation request, reserved for the Paymob
-- batch: the webhook approves idempotently on (provider, provider_ref).
ALTER TABLE gymos.activation_requests
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS provider_ref text;
CREATE UNIQUE INDEX IF NOT EXISTS activation_requests_provider_ref
 ON gymos.activation_requests(provider,provider_ref) WHERE provider_ref IS NOT NULL;
