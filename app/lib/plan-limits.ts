import type {GymState} from './domain';

// A plan's limits are a promise made on the pricing page, so the server is where they hold.
// One rule in one place, so the route and the tests cannot drift apart:
//   under the limit  → allowed
//   at the limit     → refused, with the plan's own number in the message
//   already past it  → allowed and flagged: a club sold before the limit was enforced keeps
//                      working and reaches the platform owner's over-limit list instead of
//                      being frozen mid-shift.
export type LimitKind = 'members' | 'branches';
export type LimitVerdict = 'allowed' | 'refused' | 'grandfathered';

export function limitVerdict(current: number, limit: number): LimitVerdict {
  if (!Number.isFinite(limit) || limit <= 0) return 'allowed';
  if (current < limit) return 'allowed';
  if (current > limit) return 'grandfathered';
  return 'refused';
}

/** The operation that grows a counted collection, and which limit it is measured against. */
export function limitedOperation(type: string, creating: boolean): LimitKind | null {
  if (type === 'member.save') return creating ? 'members' : null; // editing an existing member adds nothing
  if (type === 'branch.add') return 'branches';
  return null;
}

export function countFor(state: GymState, kind: LimitKind): number {
  if (kind === 'members') return state.members.filter(m => !m.archived).length;
  return state.branches.length;
}

/** The error code the client turns into a sentence at the place the action was taken. */
export function limitErrorCode(kind: LimitKind): string {
  return kind === 'members' ? 'planLimitMembers' : 'planLimitBranches';
}

export type OverLimitClub = {branchCount: number; memberCount: number; limits: {branches: number; members: number}};

/** Clubs already past a limit, for the platform owner's list — they keep working. */
export function overLimit(state: GymState, limits: {branches: number; members: number}): OverLimitClub | null {
  const memberCount = countFor(state, 'members');
  const branchCount = countFor(state, 'branches');
  const over = (Number.isFinite(limits.members) && limits.members > 0 && memberCount > limits.members)
    || (Number.isFinite(limits.branches) && limits.branches > 0 && branchCount > limits.branches);
  return over ? {branchCount, memberCount, limits} : null;
}
