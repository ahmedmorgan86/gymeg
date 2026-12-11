/**
 * Who counts as a club's staff for staff device authority: an owner or a manager.
 *
 * Kept free of server-only imports so it can be pinned by a test without a
 * database or a Firebase credential. A revoked membership never counts, and
 * neither does a role the manager app has no business enrolling: reception and
 * coach are club staff, not managers.
 */
export type ClubMembershipFields = { tenant_id?: unknown; role?: unknown; revoked?: unknown };

export function clubMembershipGrantsStaff(fields: ClubMembershipFields): boolean {
  const active = fields.revoked === false || fields.revoked === 0;
  return active && (fields.role === 'owner' || fields.role === 'manager');
}
