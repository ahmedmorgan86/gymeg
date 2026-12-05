import type {GymState} from './domain.ts';

/**
 * Operations a coach account may perform. Everything else is refused on the server,
 * whatever the client sends.
 */
export const COACH_OPS=['training.save','training.assign','training.complete','training.stop','training.archive'] as const;

export function coachAllowedOp(type:string){return (COACH_OPS as readonly string[]).includes(type);}

export type CoachScope={
  coachId:string;
  name:string;
  /** Members this coach works with: assigned to him, in his coaching subscriptions, or booked in his classes. */
  memberIds:Set<string>;
  /** Every training assignment of those members, so the coach sees the program a member is following. */
  assignmentIds:Set<string>;
  /** Classes whose coach name matches this coach record. */
  classIds:Set<string>;
};

/** Who a coach may see. Classes store the coach as a free-text name, so the match is on the trimmed name. */
export function coachScope(state:GymState,coachId:string):CoachScope{
  const coach=state.coaches?.find(c=>c.id===coachId&&!c.archived);
  const name=(coach?.name??'').trim();
  const memberIds=new Set<string>(),classIds=new Set<string>();
  for(const a of state.trainingAssignments??[])if(a.coach===coachId)memberIds.add(a.member);
  for(const c of state.coaching??[])if(c.coach===coachId)memberIds.add(c.member);
  if(name)for(const gymClass of state.classes??[])if((gymClass.coach??'').trim()===name){classIds.add(gymClass.id);for(const member of gymClass.members)memberIds.add(member);}
  const assignmentIds=new Set<string>();
  for(const a of state.trainingAssignments??[])if(memberIds.has(a.member))assignmentIds.add(a.id);
  return {coachId,name,memberIds,assignmentIds,classIds};
}

/** The coach account's linked coach record, if the owner linked one. */
export function coachLink(state:GymState,userId:string){const link=state.settings.coachLinks?.[userId];return link&&state.coaches?.some(c=>c.id===link)?link:undefined;}

/**
 * Members a coach account may read, or null when the account is not a linked coach.
 * The bounded reads (member detail, last visits) use it to admit a coach to his own
 * members: his packet carries no visits, so the packet collection check alone would
 * refuse him the member file he is supposed to work in.
 */
export function coachReadableMembers(state:GymState,userId:string):Set<string>|null{
  const link=coachLink(state,userId);
  return link?coachScope(state,link).memberIds:null;
}
