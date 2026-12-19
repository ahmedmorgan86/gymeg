-- The price list the club owner approved on 18 December 2026, and the price of a
-- branch past the number a plan includes.
--
-- These are row updates on the published catalogue, not new rows: a club keeps the
-- plan and the limits already on its licence, and only the published price list and
-- the extra-branch price change. Each row bumps its revision so a concurrent edit in
-- the platform panel is not silently overwritten.
ALTER TABLE gymos.commercial_plans ADD COLUMN IF NOT EXISTS extra_branch_minor integer;

UPDATE gymos.commercial_plans AS plan SET
  monthly_minor = price.monthly_minor,
  annual_minor = price.annual_minor,
  extra_branch_minor = price.extra_branch_minor,
  revision = plan.revision + 1
FROM (VALUES
  ('basic',    50000,  500000, 40000),
  ('standard', 95000,  950000, 40000),
  ('pro',     190000, 1900000, 40000)
) AS price(id, monthly_minor, annual_minor, extra_branch_minor)
WHERE plan.id = price.id
  AND (plan.monthly_minor, plan.annual_minor, COALESCE(plan.extra_branch_minor, -1))
      IS DISTINCT FROM (price.monthly_minor, price.annual_minor, price.extra_branch_minor);
