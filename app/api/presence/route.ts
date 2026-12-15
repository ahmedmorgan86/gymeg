import {context,reply,readSpace,readSpaceCore} from '../../lib/server-workspace';
import {currentAttendance} from '../../lib/attendance-presence';
import {withScope} from '../../lib/database';
import {assertRequestTenant} from '../../lib/request-tenant';
import {CommercialError} from '../../lib/licensing';
import {isFirestorePersistence} from '../../lib/firestore-db';
import {withEgress} from '../../lib/db-egress';
import {countEgress,topLabels} from '../../lib/egress-counter';
import {clientFacts} from '../../lib/egress-labels';
export async function GET(request:Request){
  let owner='';
  const measured=await withEgress(()=>presence(request,o=>{owner=o;}));
  if(owner&&measured.result.ok){try{countEgress(owner,'presence',measured.bytes,clientFacts(request),topLabels(measured.queries));}catch{}}
  return measured.result;
}
async function presence(request:Request,setOwner:(owner:string)=>void){try{
  const ctx=await context();if(!ctx)return reply({error:'auth'},401);setOwner(ctx.owner);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));const branch=new URL(request.url).searchParams.get('branch')??'';if(ctx.branches&&!ctx.branches.includes(branch))return reply({error:'forbidden'},403);
  if(isFirestorePersistence()){const current=await readSpace(ctx.owner);if(!current.state.branches.some(b=>b.id===branch))return reply({error:'notFound'},404);const asOf=new Date().toISOString();return reply({revision:current.revision,owner:ctx.tenantId,branch,asOf,present:currentAttendance(current.state,branch,asOf).length});}
  const result=await withScope(ctx.owner,async c=>{const row=(await c.query("SELECT revision, (payload::jsonb->>'_entityStorage')::int AS storage, payload::jsonb->'branches' AS branches, COALESCE((payload::jsonb->'settings'->'reception'->>'autoExitMinutes')::int, 120) AS auto_exit_minutes FROM gymos.gym_states WHERE user_id=$1",[ctx.owner])).rows[0];if(!row||row.storage!==1)return null;const branches=row.branches as {id:string}[]|undefined;if(!branches?.some(b=>b.id===branch))return {missing:true};const minutes=Math.max(1,Math.min(1440,row.auto_exit_minutes??120));return {revision:row.revision,minutes};});
  const asOf=new Date().toISOString();if(result&&'missing' in result)return reply({error:'notFound'},404);if(result){const {readPortalOccupancy}=await import('../../lib/member-portal-occupancy');const shared=await readPortalOccupancy(withScope,{owner:ctx.owner,branch,now:asOf,autoExitMinutes:result.minutes});if(shared.status==='ok')return reply({revision:result.revision,present:shared.occupancy,owner:ctx.tenantId,branch,asOf});}const current=await readSpaceCore(ctx.owner);if(!current.state.branches.some(b=>b.id===branch))return reply({error:'notFound'},404);return reply({revision:current.revision,owner:ctx.tenantId,branch,asOf,present:currentAttendance(current.state,branch,asOf).length});
  }catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);return reply({error:'unavailable'},503);}}
