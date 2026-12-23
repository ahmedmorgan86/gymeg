-- 23 December 2026: the catalogue named three Pro differences that never existed in the code -
-- allBranchReports, activityExport and prioritySupport. A plan must not sell a feature nobody can
-- use, so the keys leave every stored plan here. They come back in the same change that enforces
-- one of them, never before it.
--
-- The guard is the stored keys themselves: a plan that never carried them is not rewritten and its
-- revision does not move, so replaying this migration changes nothing.
UPDATE gymos.commercial_plans
SET features = features - 'allBranchReports' - 'activityExport' - 'prioritySupport',
    revision = revision + 1
WHERE features ?| array['allBranchReports','activityExport','prioritySupport'];
