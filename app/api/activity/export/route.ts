import {CommercialError} from '../../../lib/licensing';
import {context,reply,readSpace} from '../../../lib/server-workspace';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {getPool} from '../../../lib/database';
import {activityPage} from '../../../lib/activity-history';
import {isFirestorePersistence} from '../../../lib/firestore-db';
import {archivedEvents} from '../../../lib/activity-archive';
import {clubAllows} from '../../../lib/plan-features';
import {csvCell} from '../../../lib/csv';
import {dayAt} from '../../../lib/domain';
import type {Event} from '../../../lib/domain';
export const dynamic='force-dynamic';

// The activity log, as a file. Pro's difference (Ahmed, 25 December 2026): every plan can read the log
// on screen, and exporting it is the paid extra. So this route checks the plan first, then the same
// role and branch rules the screen already applies - an owner or manager, one branch they may see.
const MAX_ROWS=20000;
const day=(value:string|null,fallback:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value??'')?String(value):fallback;

export async function GET(request:Request){
 let c;
 try{
  const ctx=await context();
  if(!ctx)return reply({error:'auth'},401);
  if(!['owner','manager'].includes(ctx.role))return reply({error:'forbidden'},403);
  assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
  const q=new URL(request.url).searchParams;
  if(q.get('owner')!==ctx.tenantId)return reply({error:'clubChanged'},409);
  // The plan gate sits before any read: a club without the feature gets an answer, not a slow failure.
  if(!await clubAllows(ctx.owner,'activityExport'))return reply({error:'featureUnavailable'},403);
  const {state}=await readSpace(ctx.owner);
  const branch=q.get('branch')??'';
  if(!branch||!state.branches.some(b=>b.id===branch))return reply({error:'forbidden'},403);
  if(ctx.branches&&!ctx.branches.includes(branch))return reply({error:'forbidden'},403);
  const today=dayAt(new Date().toISOString(),state.settings.timezone);
  const from=day(q.get('from'),today),to=day(q.get('to'),today);
  if(from>to)return reply({error:'invalid'},400);
  const ar=q.get('lang')!=='en';
  let events:Event[]=[];
  if(isFirestorePersistence()){
   const recent=await readSpace(ctx.owner);
   events=activityPage(await archivedEvents(ctx.owner),recent.state.events,branch);
  }else{
   c=await getPool().connect();
   await c.query('BEGIN');
   await c.query("SELECT set_config('app.gym_owner',$1,true)",[ctx.owner]);
   const result=await c.query(`SELECT payload FROM (
     SELECT at,event_id,payload FROM gymos.gym_activity_archive WHERE owner_id=$1 AND branch=$2
     UNION ALL
     SELECT payload->>'at',entity_id,payload FROM gymos.gym_entities e WHERE owner_id=$1 AND branch=$2 AND collection='events'
       AND NOT EXISTS(SELECT 1 FROM gymos.gym_activity_archive a WHERE a.owner_id=e.owner_id AND a.event_id=e.entity_id)
   ) history WHERE at>=$3::date AND at<($4::date+1) ORDER BY at DESC,event_id DESC LIMIT $5`,[ctx.owner,branch,from,to,MAX_ROWS+1]);
   await c.query('COMMIT');
   c.release();c=undefined;
   events=result.rows.map(r=>r.payload as Event);
   if(events.length>MAX_ROWS)return reply({error:'exportTooLarge',message:'The activity log for this period is longer than one file. Narrow the dates and export again.',cap:{maxRows:MAX_ROWS}},400);
  }
  const inRange=events.filter(e=>{const d=dayAt(e.at,state.settings.timezone);return d>=from&&d<=to;});
  if(inRange.length>MAX_ROWS)return reply({error:'exportTooLarge',message:'The activity log for this period is longer than one file. Narrow the dates and export again.',cap:{maxRows:MAX_ROWS}},400);
  const head=ar?['الوقت','النوع','المستخدم','التفاصيل']:['at','kind','actor','detail'];
  const rows=inRange.map(e=>[e.at,e.kind,e.actor??'',e.detail??'']);
  const csv='\ufeff'+[head,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n');
  return new Response(csv,{status:200,headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="gymos-activity-${branch}-${from}-${to}.csv"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }catch(error){
  if(c)await c.query('ROLLBACK').catch(()=>{});
  if(error instanceof CommercialError)return reply({error:error.code},error.status);
  return reply({error:'unavailable'},503);
 }finally{c?.release();}
}
