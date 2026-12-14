import type { GymState } from './domain';

export type OptInState = 'agreed' | 'refused' | 'never';
export type OptInFilter = 'all' | OptInState;

export type OptInGroups = {
  live: GymState['members'];
  agreed: GymState['members'];
  refused: GymState['members'];
  never: GymState['members'];
};

/**
 * Consent has three real states, not two. `agreed` is an explicit yes; `refused` is an
 * explicit no, recorded by the member or by staff and always carrying who and when;
 * `never` is a member nobody has asked, which is not a no and must never be treated as
 * a yes. Archived and demo members are not messaged, so they are left out of the counts.
 */
export function optInGroups(state: Pick<GymState, 'members'>, branch: string): OptInGroups {
  const live = state.members.filter((m) => m.branch === branch && !m.archived && !m.demo);
  return {
    live,
    agreed: live.filter((m) => m.whatsapp?.enabled === true),
    refused: live.filter((m) => m.whatsapp?.enabled === false),
    never: live.filter((m) => m.whatsapp?.enabled !== true && m.whatsapp?.enabled !== false),
  };
}

export function optInShown(groups: OptInGroups, filter: OptInFilter): GymState['members'] {
  if (filter === 'agreed') return groups.agreed;
  if (filter === 'refused') return groups.refused;
  if (filter === 'never') return groups.never;
  return groups.live;
}

export function optInCounts(groups: OptInGroups) {
  return {
    agreed: groups.agreed.length,
    refused: groups.refused.length,
    never: groups.never.length,
    total: groups.live.length,
  };
}
