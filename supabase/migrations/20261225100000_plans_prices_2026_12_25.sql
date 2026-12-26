-- 25 December 2026: the price list Ahmed published, and the limits that go with it.
--
-- Basic    450 / 4,500 a month/year, 1 branch, 150 members, 5 staff, no extra branch.
-- Standard 990 / 9,900, 2 branches (4 with extra branches at 400 each), 600 members, 20 staff.
-- Pro      2,190 / 21,900, 5 branches (10 with extra branches at 350 each), 3,000 members, 75 staff.
--
-- What this migration does NOT do, on purpose: it does not touch a single licence. Every club keeps
-- the plan, the limits and the term already stored on its row in gymos.tenant_licenses, which is how
-- "do not break a running subscription" is satisfied literally rather than by promise. The inventory
-- taken before this change (25 December 2026) found nine licences, all on `custom`, none paid; the
-- only club above any new ceiling is Morgan Club at two branches, and it is on platform-owner-free,
-- so nothing here reaches it.
--
-- Rollback: gymos.commercial_plans_snapshot_20261225 is the catalogue exactly as it was before this
-- file ran. The reverse is
--   UPDATE gymos.commercial_plans p SET monthly_minor=s.monthly_minor, annual_minor=s.annual_minor,
--     extra_branch_minor=s.extra_branch_minor, limits=s.limits, features=s.features, revision=p.revision+1
--   FROM gymos.commercial_plans_snapshot_20261225 s WHERE s.id=p.id AND p.id IN ('basic','standard','pro');
-- and the trial function below is restored by re-running 20261222210000's CREATE OR REPLACE.

-- 1. The catalogue as it was, so a rollback compares against rows rather than someone's memory.
CREATE TABLE IF NOT EXISTS gymos.commercial_plans_snapshot_20261225 AS
SELECT id,name,currency,monthly_minor,annual_minor,perpetual_minor,maintenance_minor,
       extra_branch_minor,limits,features,published,revision,now() AS taken_at
FROM gymos.commercial_plans;

-- 2. The ceiling an extra branch can reach. `limits.branches` stays "what the plan includes";
--    max_branches is where selling stops and the club is asked to move up (Standard 4 -> Pro,
--    Pro 10 -> a custom quote). Basic sells no extra branch at all, so its ceiling is its one branch.
ALTER TABLE gymos.commercial_plans ADD COLUMN IF NOT EXISTS max_branches integer;

-- 3. The three published plans. The guard is the stored values themselves: a plan already carrying
--    these numbers is not rewritten and its revision does not move, so replaying this changes nothing.
UPDATE gymos.commercial_plans SET
 monthly_minor=45000, annual_minor=450000, extra_branch_minor=0, max_branches=1,
 limits='{"branches":1,"members":150,"staff":5}'::jsonb,
 features=COALESCE(features,'{}'::jsonb)||'{"sms":true,"pulse":false,"whatsappAutomation":false,"gates":false,"allBranchReports":false,"activityExport":false,"customPermissions":false}'::jsonb,
 revision=revision+1
WHERE id='basic'
  AND (monthly_minor,annual_minor,COALESCE(extra_branch_minor,-1),COALESCE(max_branches,-1))
      IS DISTINCT FROM (45000,450000,0,1);

UPDATE gymos.commercial_plans SET
 monthly_minor=99000, annual_minor=990000, extra_branch_minor=40000, max_branches=4,
 limits='{"branches":2,"members":600,"staff":20}'::jsonb,
 features=COALESCE(features,'{}'::jsonb)||'{"sms":true,"pulse":true,"whatsappAutomation":true,"gates":true,"allBranchReports":false,"activityExport":false,"customPermissions":false}'::jsonb,
 revision=revision+1
WHERE id='standard'
  AND (monthly_minor,annual_minor,COALESCE(extra_branch_minor,-1),COALESCE(max_branches,-1))
      IS DISTINCT FROM (99000,990000,40000,4);

UPDATE gymos.commercial_plans SET
 monthly_minor=219000, annual_minor=2190000, extra_branch_minor=35000, max_branches=10,
 limits='{"branches":5,"members":3000,"staff":75}'::jsonb,
 features=COALESCE(features,'{}'::jsonb)||'{"sms":true,"pulse":true,"whatsappAutomation":true,"gates":true,"allBranchReports":true,"activityExport":true,"customPermissions":true}'::jsonb,
 revision=revision+1
WHERE id='pro'
  AND (monthly_minor,annual_minor,COALESCE(extra_branch_minor,-1),COALESCE(max_branches,-1))
      IS DISTINCT FROM (219000,2190000,35000,10);

-- 4. A new trial runs on the Standard plan: two branches, 600 members, 20 staff, and the four
--    features Standard sells (SMS, Pulse, automated WhatsApp, gates). Pro's three differences stay
--    off, because the trial sells Standard, not Pro.
--
--    Where the trial stood before this file: a club is created on plan_id='custom'
--    (app/lib/commercial.ts:93) and start_public_trial only rewrote the limits, never the plan, so a
--    trial ran on `custom`'s feature block - every feature on, including the three Pro ones - with a
--    hardcoded {"branches":1,"members":1000,"staff":5}. So the trial was not feature-starved; it was
--    a one-branch club holding the whole matrix. It now gets the plan it is actually trialling, and
--    the page, the licence and the enforcement name the same thing.
CREATE OR REPLACE FUNCTION gymos.start_public_trial(target text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE actor text:=current_setting('app.actor',true); current_license gymos.tenant_licenses%ROWTYPE;
 started timestamptz:=clock_timestamp(); expires timestamptz;
BEGIN
 IF actor IS NULL OR actor='' OR NOT EXISTS(SELECT 1 FROM gymos.tenants t
 JOIN gymos.tenant_memberships m ON m.tenant_id=t.id
 WHERE t.id=target AND t.created_by=actor AND m.user_id=actor AND m.role='owner' AND NOT m.revoked)
 THEN RAISE EXCEPTION 'trial_forbidden' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('public-trial:'||actor,0));
 PERFORM 1 FROM gymos.tenants WHERE id=target FOR UPDATE;
 SELECT * INTO current_license FROM gymos.tenant_licenses WHERE tenant_id=target FOR UPDATE;
 IF EXISTS(SELECT 1 FROM gymos.trial_claims WHERE owner_id=actor OR tenant_id=target)
 THEN RAISE EXCEPTION 'trial_used' USING ERRCODE='P0001'; END IF;
 IF current_license.tenant_id IS NULL OR current_license.status<>'pending' OR current_license.starts_at IS NOT NULL
 THEN RAISE EXCEPTION 'trial_unavailable' USING ERRCODE='P0001'; END IF;
 expires:=started+interval '336 hours';
 INSERT INTO gymos.trial_claims VALUES(actor,target,started,expires);
 UPDATE gymos.tenant_licenses SET plan_id='standard',mode='trial',status='active',starts_at=started,ends_at=expires,
 maintenance_until=NULL,
 limits=(SELECT limits FROM gymos.commercial_plans WHERE id='standard'),
 revision=revision+1,updated_at=started
 WHERE tenant_id=target;
 INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details)
 VALUES(gen_random_uuid()::text,actor,target,'trial.started',jsonb_build_object('startsAt',started,'endsAt',expires,'plan','standard'));
 RETURN jsonb_build_object('startsAt',started,'endsAt',expires);
END $$;

-- 5. The deploy stops if the catalogue is not what this file says it is, rather than serving a page
--    whose numbers and whose enforcement disagree.
DO $$
DECLARE bad text;
BEGIN
 SELECT string_agg(id,', ') INTO bad FROM gymos.commercial_plans
 WHERE (id='basic' AND (monthly_minor<>45000 OR annual_minor<>450000 OR limits->>'members'<>'150'))
    OR (id='standard' AND (monthly_minor<>99000 OR annual_minor<>990000 OR limits->>'members'<>'600'))
    OR (id='pro' AND (monthly_minor<>219000 OR annual_minor<>2190000 OR limits->>'members'<>'3000'))
    OR (id IN('basic','standard','pro') AND (features IS NULL OR max_branches IS NULL));
 IF bad IS NOT NULL THEN
  RAISE EXCEPTION 'plan catalogue is not the published price list: %', bad;
 END IF;
END $$;
