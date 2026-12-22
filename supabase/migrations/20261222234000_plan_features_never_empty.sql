-- A plan that cannot name its features entitles nobody to anything (app/lib/plan-flags.ts), so the
-- database has to stop such a plan from existing. Two halves, and they ship together with the code
-- change that made the check fail closed: a row that is NULL would take every feature from a club
-- that is paying, and a licence pointing at a plan id that has no row is the same thing from the
-- other side.
--
-- 1. platform-owner-free carries four of the seven flags. Two live clubs run on it (Morgan Club and
--    the accounting test club), and a fail-closed check would take allBranchReports, activityExport
--    and prioritySupport from them. They are added explicitly first, before anything is enforced.
UPDATE gymos.commercial_plans SET
 features = features || '{"allBranchReports":true,"activityExport":true,"prioritySupport":true}'::jsonb,
 revision = revision + 1
WHERE id = 'platform-owner-free'
 AND (features IS NULL OR NOT (features ? 'allBranchReports') OR NOT (features ? 'activityExport') OR NOT (features ? 'prioritySupport'));

-- 2. Any plan nobody is on gets an explicit empty block rather than NULL: an empty block means "no
--    features granted", which is a decision, and NULL is the absence of one. A plan that a club is
--    on keeps whatever it has - if it is still NULL after this, the ALTER below refuses and the
--    deploy stops, because that state needs a person, not a default.
UPDATE gymos.commercial_plans p SET features = '{}'::jsonb
WHERE p.features IS NULL
 AND NOT EXISTS (SELECT 1 FROM gymos.tenant_licenses l WHERE l.plan_id = p.id);

ALTER TABLE gymos.commercial_plans ALTER COLUMN features SET DEFAULT '{}'::jsonb;
ALTER TABLE gymos.commercial_plans ALTER COLUMN features SET NOT NULL;

-- 3. A licence cannot point at a plan that does not exist. NOT VALID so the constraint applies to
--    every row written from now on without rewriting history; a missing plan id is exactly the case
--    that used to reach the application as "no row" and quietly switch a club off.
ALTER TABLE gymos.tenant_licenses
 ADD CONSTRAINT tenant_licenses_plan_fk FOREIGN KEY (plan_id) REFERENCES gymos.commercial_plans(id) NOT VALID;

-- 4. The deploy stops if a club is left on a plan that still cannot name its features.
DO $$
DECLARE broken text;
BEGIN
 SELECT string_agg(DISTINCT l.plan_id, ', ') INTO broken
 FROM gymos.tenant_licenses l
 LEFT JOIN gymos.commercial_plans p ON p.id = l.plan_id
 WHERE p.id IS NULL OR p.features IS NULL;
 IF broken IS NOT NULL THEN
  RAISE EXCEPTION 'a club is on a plan with no features row: %', broken;
 END IF;
END $$;
