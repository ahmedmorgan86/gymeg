import {getPool} from '../../../lib/database';
import {readSpaceCore,reply} from '../../../lib/server-workspace';
import {sendCommunityPush} from '../../../lib/web-push';
import {dayAt} from '../../../lib/domain';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {cronAuthorized} from '../../../lib/cron-auth';
import {reminderStep,reminderText} from '../../../lib/licence-reminders';

export const maxDuration=60;
const CRON_NAME='licence-reminders';
const PAGE=20;
const BUDGET_MS=45000;

/**
 * Daily licence expiry reminders: 7, 3 and 1 day before a paid licence ends the
 * club's owner and managers get one push with the end date and the transfer
 * details.
 *
 * A step is claimed in gymos.licence_reminders only after a send actually reached
 * a device, and a step that is already claimed for today is never a candidate
 * again. Those two rules together are what make the run safe to repeat: a club
 * whose read throws, or whose send reaches nobody, keeps its reminder for the next
 * run, and a second run the same day moves on to the clubs the first run could not
 * reach instead of spending its page on the same twenty.
 */
export async function GET(request:Request){
 if(!await cronAuthorized(request))return reply({error:'forbidden'},403);
 await cronRunStart(CRON_NAME,cronSource(request));
 try{
  const result=await runDue();
  await cronRunFinish(CRON_NAME,'ok',result);
  return reply(result);
 }catch(error){
  await cronRunFinish(CRON_NAME,'error',{error:error instanceof Error?error.message:String(error)});
  throw error;
 }
}

type Due={tenant:string;owner:string;name:string;ends_at:string;step:7|3|1;instapay:string;wallet:string};

async function runDue(){
 const today=dayAt(new Date().toISOString(),'Africa/Cairo');
 const client=await getPool().connect();
 const due:Due[]=[];
 let checked=0;
 let already=0;
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.platform','1',true)");
  const settings=(await client.query('SELECT payload FROM gymos.platform_settings LIMIT 1')).rows[0]?.payload as {instapayAddress?:string;walletNumber?:string}|undefined;
  const rows=(await client.query(
   `SELECT t.id AS tenant_id,t.storage_key AS owner,t.name,l.ends_at::text AS ends_at
      FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id
     WHERE l.status='active' AND l.mode IN ('monthly','annual')
       AND l.ends_at IS NOT NULL AND t.name NOT LIKE '[deleted]%'
     ORDER BY t.id`
  )).rows as {tenant_id:string;owner:string;name:string;ends_at:string}[];
  checked=rows.length;
  const claimed=(await client.query(
   'SELECT tenant_id,days FROM gymos.licence_reminders WHERE sent_on=$1::date',
   [today]
  )).rows as {tenant_id:string;days:number}[];
  const done=new Set(claimed.map(row=>`${row.tenant_id}:${row.days}`));
  for(const row of rows){
   const step=reminderStep(row.ends_at,today);
   if(!step)continue;
   if(done.has(`${row.tenant_id}:${step}`)){already++;continue;}
   due.push({tenant:row.tenant_id,owner:row.owner,name:row.name,ends_at:row.ends_at,step,instapay:String(settings?.instapayAddress??''),wallet:String(settings?.walletNumber??'')});
  }
  await client.query('COMMIT');
 }catch(error){
  await client.query('ROLLBACK').catch(()=>{});
  throw error;
 }finally{client.release();}

 // Send first, claim second, and only when something was actually delivered. A
 // club that cannot be read, or that has no device to notify, stays unclaimed and
 // is picked up by the next run; the per-day push tag stops a double delivery in
 // the window before the claim is written.
 const startedAt=Date.now();
 let sent=0,claimed=0,undelivered=0,failed=0,skipped=0,processed=0;
 const claimClient=await getPool().connect();
 try{
  for(const item of due){
   if(processed>=PAGE||Date.now()-startedAt>BUDGET_MS){skipped++;continue;}
   processed++;
   const text=reminderText(item.step,item.ends_at,{instapay:item.instapay,wallet:item.wallet});
   let delivered=0;
   try{
    const {state}=await readSpaceCore(item.owner);
    for(const branch of state.branches){
     const result=await sendCommunityPush(item.owner,branch.id,'staff',null,'/clubs',`licence-${item.step}-${today}`,{title:state.settings.name||'GymEG',body:text});
     delivered+=Number(result?.sent??0);
    }
   }catch(error){
    failed++;
    console.warn(`[licence-reminders] ${item.tenant} step ${item.step} not sent, left unclaimed: ${error instanceof Error?error.message:'unknown'}`);
    continue;
   }
   sent+=delivered;
   if(delivered<=0){
    undelivered++;
    console.warn(`[licence-reminders] ${item.tenant} step ${item.step} reached no device, left unclaimed`);
    continue;
   }
   await claimClient.query(
    'INSERT INTO gymos.licence_reminders(tenant_id,days,sent_on) VALUES($1,$2,$3::date) ON CONFLICT DO NOTHING',
    [item.tenant,item.step,today]
   );
   claimed++;
  }
 }finally{claimClient.release();}
 return {today,checked,due:due.length,already,sent,claimed,undelivered,failed,skipped};
}
