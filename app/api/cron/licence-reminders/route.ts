import {getPool} from '../../../lib/database';
import {readSpaceCore,reply} from '../../../lib/server-workspace';
import {sendCommunityPush} from '../../../lib/web-push';
import {dayAt} from '../../../lib/domain';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {cronAuthorized} from '../../../lib/cron-auth';
import {ENDED_ALERT_EVENT,endedAlertDetail,reminderStep,reminderText} from '../../../lib/licence-reminders';
import {notifyOwnerTelegram} from '../../../lib/owner-telegram';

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
  const ended=await alertEndedSubscriptions();
  const payload={...result,ended};
  await cronRunFinish(CRON_NAME,'ok',payload);
  return reply(payload);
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
     WHERE l.status='active' AND l.mode IN ('monthly','annual','trial')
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

/**
 * When a subscription has actually ended, the platform owner is told once - not once a
 * day. The claim is keyed by the club and the exact end date, so reactivating a club and
 * letting it run out again alerts again, while a second run on the same expiry stays quiet.
 *
 * The alert is only claimed after the message was accepted by Telegram: a run that could
 * not reach him leaves the row unclaimed for the next run, which is the same rule the
 * reminders use. Nothing here touches club data; it reads a licence row and writes one
 * operational row.
 */
// The club id is text in gymos.tenants and uuid in this claim table, so the id is cast on the
// way in and on the way back out. Postgres has no uuid = text operator, and a missing cast here
// took the whole route down with a 500 - reminders included - the first time it ran for real.
type Ended={tenant_id:string;name:string;mode:string;ends_at:string};

async function alertEndedSubscriptions(){
 const rows=await endedSubscriptions();
 const startedAt=Date.now();
 let sent=0,failed=0,skipped=0;
 const client=await getPool().connect();
 try{
  for(const row of rows){
   if(Date.now()-startedAt>20000){skipped++;continue;}
   const ok=await notifyOwnerTelegram(ENDED_ALERT_EVENT,endedAlertDetail(row.name,row.mode,row.ends_at));
   if(!ok){failed++;console.warn(`[licence-reminders] ended alert for ${row.tenant_id} not accepted by Telegram, left unclaimed`);continue;}
   await client.query(
    'INSERT INTO gymos.subscription_end_alerts(tenant_id,ends_at) VALUES($1::uuid,$2) ON CONFLICT DO NOTHING',
    [row.tenant_id,row.ends_at]
   );
   sent++;
  }
 }finally{client.release();}
 return {due:rows.length,sent,failed,skipped};
}

async function endedSubscriptions(){
 const client=await getPool().connect();
 try{
  // The setting below is transaction-local (third argument true), so it dies with the statement
  // that sets it. Without a transaction around it the licences query runs as the app role with no
  // app.platform, the row-level policy hides every row, and this returns nothing while the route
  // still answers 200. runDue() already wraps its own call the same way.
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.platform','1',true)");
  const rows=(await client.query(
   `SELECT t.id AS tenant_id,t.name,l.mode,l.ends_at::text AS ends_at
      FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id
     WHERE l.status='active' AND l.mode IN ('trial','monthly','annual')
       AND l.ends_at IS NOT NULL AND l.ends_at <= now()
       AND t.name NOT LIKE '[deleted]%'
       AND NOT EXISTS (SELECT 1 FROM gymos.subscription_end_alerts a WHERE a.tenant_id=t.id::uuid AND a.ends_at=l.ends_at)
     ORDER BY l.ends_at
     LIMIT 15`
  )).rows as Ended[];
  await client.query('COMMIT');
  return rows;
 }catch(error){
  await client.query('ROLLBACK');
  throw error;
 }finally{client.release();}
}
