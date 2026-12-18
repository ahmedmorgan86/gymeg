-- Ahmed approved three differences that make Pro a different product, not a bigger Standard:
-- consolidated reports across every branch, an export of the activity log, and priority support.
--
-- plan-flags treats a missing key as allowed, so a club never loses something it already has.
-- That is exactly why the two lower plans are written explicitly here: without these rows Basic
-- and Standard would inherit the new features switched on.
UPDATE gymos.commercial_plans AS plan SET
  features = COALESCE(plan.features,'{}'::jsonb)
    || '{"allBranchReports":false,"activityExport":false,"prioritySupport":false}'::jsonb,
  revision = plan.revision + 1
WHERE plan.id IN ('basic','standard')
  AND (COALESCE(plan.features,'{}'::jsonb) ->> 'allBranchReports') IS DISTINCT FROM 'false';

UPDATE gymos.commercial_plans AS plan SET
  features = COALESCE(plan.features,'{}'::jsonb)
    || '{"allBranchReports":true,"activityExport":true,"prioritySupport":true}'::jsonb,
  revision = plan.revision + 1
WHERE plan.id = 'pro'
  AND (COALESCE(plan.features,'{}'::jsonb) ->> 'allBranchReports') IS DISTINCT FROM 'true';
