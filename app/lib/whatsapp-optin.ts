import type { GymState } from './domain';

/**
 * What is actually known about a member's WhatsApp consent. There are five facts here, not
 * three, because a recorded answer is not the same thing as the member's own answer:
 *
 *   agreed    the member said yes (the only yes that is theirs)
 *   staffYes  a yes somebody recorded for them
 *   staffNo   a no somebody recorded for them
 *   refused   the member said no (the only thing that may be called a refusal)
 *   never     nobody has asked, which is not a no and must never be treated as a yes
 *
 * Archived and demo members are not messaged, so they are left out of the counts.
 */
export type OptInState = 'agreed' | 'staffYes' | 'staffNo' | 'refused' | 'never';
export type OptInFilter = 'all' | OptInState;

export type OptInGroups = {
  live: GymState['members'];
  agreed: GymState['members'];
  staffYes: GymState['members'];
  staffNo: GymState['members'];
  refused: GymState['members'];
  never: GymState['members'];
};

export function optInStateOf(member: GymState['members'][number]): OptInState {
  const consent = member.whatsapp;
  if (!consent) return 'never';
  if (consent.enabled === true) return consent.actor === 'member' ? 'agreed' : 'staffYes';
  if (consent.enabled === false) return consent.actor === 'member' ? 'refused' : 'staffNo';
  return 'never';
}

export function optInGroups(state: Pick<GymState, 'members'>, branch: string): OptInGroups {
  const live = state.members.filter((m) => m.branch === branch && !m.archived && !m.demo);
  const of = (s: OptInState) => live.filter((m) => optInStateOf(m) === s);
  return {
    live,
    agreed: of('agreed'),
    staffYes: of('staffYes'),
    staffNo: of('staffNo'),
    refused: of('refused'),
    never: of('never'),
  };
}

export function optInShown(groups: OptInGroups, filter: OptInFilter): GymState['members'] {
  if (filter === 'all') return groups.live;
  return groups[filter];
}

export function optInCounts(groups: OptInGroups) {
  return {
    agreed: groups.agreed.length,
    staffYes: groups.staffYes.length,
    staffNo: groups.staffNo.length,
    refused: groups.refused.length,
    never: groups.never.length,
    total: groups.live.length,
  };
}
