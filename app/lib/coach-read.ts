import {readSpaceSlice} from './server-workspace.ts';
import {coachReadableMembers} from './coach-scope.ts';

/**
 * Members a coach account may read through the bounded reads (member detail, last
 * visits, open visits), or null for every other role.
 *
 * The scope has to come from a slice: readSpaceMeta returns settings and branches with
 * every entity collection empty, so the coach record that coachReadableMembers needs
 * would never be there. These four collections are all coachScope reads, and the packet
 * already ships them to a coach.
 */
export async function coachReadableMembersFor(ctx:{owner:string;role:string;user:{userId:string}}):Promise<Set<string>|null>{
  if(ctx.role!=='coach')return null;
  const slice=await readSpaceSlice(ctx.owner,{collections:['coaches','trainingAssignments','coaching','classes']});
  return coachReadableMembers(slice.state,ctx.user.userId);
}
