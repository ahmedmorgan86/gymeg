-- Coach role: a staff account that manages only its own members' training.
-- Widens the three role checks; existing rows are unaffected.
ALTER TABLE gymos.tenant_memberships DROP CONSTRAINT IF EXISTS tenant_memberships_role_check;
ALTER TABLE gymos.tenant_memberships ADD CONSTRAINT tenant_memberships_role_check CHECK(role IN ('owner','manager','reception','coach'));
ALTER TABLE gymos.gym_access DROP CONSTRAINT IF EXISTS gym_access_role_check;
ALTER TABLE gymos.gym_access ADD CONSTRAINT gym_access_role_check CHECK(role IN ('manager','reception','coach'));
ALTER TABLE gymos.gym_invites DROP CONSTRAINT IF EXISTS gym_invites_role_check;
ALTER TABLE gymos.gym_invites ADD CONSTRAINT gym_invites_role_check CHECK(role IN ('manager','reception','coach'));
