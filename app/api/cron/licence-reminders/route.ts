import {getPool} from '../../../lib/database';
import {readSpaceCore,reply} from '../../../lib/server-workspace';
import {sendCommunityPush} from '../../../lib/web-push';
import {dayAt} from '../../../lib/domain';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {cronAuthorized} from '../../../lib/cron-auth';
import {endedAlertKind,endedClubMessage,endedOwnerMessage,graceClubMessage,graceOwnerMessage,graceUntilOf,ownerReminderMessage,planLabel,reminderStep,reminderText} from '../../../lib/licence-reminders';
import {notifyOwnerTelegramText} from '../../../lib/owner-telegram';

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
 * a device - or after the platform owner's own message listing it was accepted by
 * Telegram - and a step that is already claimed for today is never a candidate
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
 let sent=0,claimed=0,undelivered=0,failed=0,skipped=0,processed=0,ownerTold=0;
 const reminded:{name:string;step:7|3|1;endsAt:string;reached:number}[]=[];
 const unreached:{tenant:string;step:7|3|1}[]=[];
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
   reminded.push({name:item.name,step:item.step,endsAt:item.ends_at,reached:delivered});
   if(delivered<=0){
    undelivered++;
    unreached.push({tenant:item.tenant,step:item.step});
    console.warn(`[licence-reminders] ${item.tenant} step ${item.step} reached no device`);
    continue;
   }
   await claimClient.query(
    'INSERT INTO gymos.licence_reminders(tenant_id,days,sent_on) VALUES($1,$2,$3::date) ON CONFLICT DO NOTHING',
    [item.tenant,item.step,today]
   );
   claimed++;
  }
  // He reads his phone, not a claim table. One message per run names every club whose term is
  // running out and says whether that club's own devices actually got the reminder - the fact
  // the table never carried. A club that reached no device is claimed only when this message was
  // accepted, which is the same rule the reminders and the ended alerts use: an alert nobody
  // received is never recorded as sent, so the next run tries that club again.
  if(reminded.length){
   const told=await notifyOwnerTelegramText(ownerReminderMessage(reminded));
   if(told){
    ownerTold=reminded.length;
    for(const row of unreached){
     await claimClient.query(
      'INSERT INTO gymos.licence_reminders(tenant_id,days,sent_on) VALUES($1,$2,$3::date) ON CONFLICT DO NOTHING',
      [row.tenant,row.step,today]
     );
     claimed++;
    }
   }else if(unreached.length){
    console.warn(`[licence-reminders] owner message not accepted, ${unreached.length} club(s) left unclaimed`);
   }
  }
 }finally{claimClient.release();}
 return {today,checked,due:due.length,already,sent,claimed,undelivered,failed,skipped,ownerTold};
}

/**
 * When a subscription term ends, the platform owner is told once per state - not once a
 * day. Grace and locked are separate alerts with separate claims: the term ending starts
 * the 3-day grace while the club keeps working, so that alert says grace started and how
 * long is left, and the "account locked" alert is owed only once grace is over (or at
 * once for a cancelled licence, which gets no grace). The claim is keyed by the club, the
 * exact end date and the kind, so reactivating a club and letting it run out again alerts
 * again, while a second run on the same state stays quiet.
 *
 * The alert is only claimed after the message was accepted by Telegram: a run that could
 * not reach him leaves the row unclaimed for the next run, which is the same rule the
 * reminders use. Nothing here touches club data; it reads a licence row and writes one
 * operational row.
 */
// The club id is text in gymos.tenants and uuid in this claim table, so the id is cast on the
// way in and on the way back out. Postgres has no uuid = text operator, and a missing cast here
// took the whole route down with a 500 - reminders included - the first time it ran for real.
type Ended={tenant_id:string;owner:string;name:string;mode:string;ends_at:string;grace_until:string|null;cancelled_at:string|null;plan_name:string|null;claimed_kinds:string[]|null;instapay:string;wallet:string};

async function alertEndedSubscriptions(){
 const rows=await endedSubscriptions();
 const startedAt=Date.now();
 let sent=0,failed=0,skipped=0,already=0;
 const client=await getPool().connect();
 try{
  for(const row of rows){
   if(Date.now()-startedAt>20000){skipped++;continue;}
   const nowMs=Date.now();
   const kind=endedAlertKind(row,nowMs);
   if(!kind||(row.claimed_kinds??[]).includes(kind)){already++;continue;}
   const plan=planLabel(row.mode,row.plan_name);
   const graceUntil=graceUntilOf(row);
   const ownerText=kind==='grace'?graceOwnerMessage(row.name,plan,row.ends_at,graceUntil,nowMs):endedOwnerMessage(row.name,plan,row.ends_at);
   const clubText=kind==='grace'?graceClubMessage(row.name,plan,row.ends_at,graceUntil,nowMs,{instapay:row.instapay,wallet:row.wallet}):endedClubMessage(row.name,plan,row.ends_at);
   const ok=await notifyOwnerTelegramText(ownerText);
   if(!ok){failed++;console.warn(`[licence-reminders] ended alert for ${row.tenant_id} not accepted by Telegram, left unclaimed`);continue;}
   // The club hears the same news on the channel its own devices already use for the 7/3/1
   // reminders. It never names the platform panel: that screen is his, not theirs. A club with
   // no device is not a failure of the alert - he has been told - so the claim is written on his
   // message and the club push is reported in the log either way.
   let clubReached=0;
   try{
    const {state}=await readSpaceCore(row.owner);
    for(const branch of state.branches){
     const result=await sendCommunityPush(row.owner,branch.id,'staff',null,'/clubs',`licence-${kind}-${row.ends_at.slice(0,10)}`,{title:state.settings.name||'GymEG',body:clubText});
     clubReached+=Number(result?.sent??0);
    }
   }catch(error){
    console.warn(`[licence-reminders] club message for ${row.tenant_id} not sent: ${error instanceof Error?error.message:'unknown'}`);
   }
   await client.query(
    'INSERT INTO gymos.subscription_end_alerts(tenant_id,ends_at,kind) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
    [row.tenant_id,row.ends_at,kind]
   );
   console.log(`[licence-reminders] ${kind} alert sent for ${row.tenant_id} (${row.ends_at.slice(0,10)}), club push reached ${clubReached} device(s)`);
   sent++;
  }
 }finally{client.release();}
 return {due:rows.length,sent,failed,skipped,already};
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
   `SELECT t.id AS tenant_id,t.storage_key AS owner,t.name,l.mode,l.ends_at::text AS ends_at,
           l.grace_until::text AS grace_until,l.cancelled_at::text AS cancelled_at,p.name AS plan_name,
           (SELECT array_agg(a.kind) FROM gymos.subscription_end_alerts a WHERE a.tenant_id=t.id AND a.ends_at=l.ends_at) AS claimed_kinds,
           COALESCE((SELECT payload->>'instapayAddress' FROM gymos.platform_settings LIMIT 1),'') AS instapay,
           COALESCE((SELECT payload->>'walletNumber' FROM gymos.platform_settings LIMIT 1),'') AS wallet
      FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id
      LEFT JOIN gymos.commercial_plans p ON p.id=l.plan_id
     WHERE l.status='active' AND l.mode IN ('trial','monthly','annual')
       AND l.ends_at IS NOT NULL AND l.ends_at <= now()
       AND t.name NOT LIKE '[deleted]%'
       AND NOT EXISTS (SELECT 1 FROM gymos.subscription_end_alerts a WHERE a.tenant_id=t.id AND a.ends_at=l.ends_at AND a.kind='locked'
                        AND (l.cancelled_at IS NOT NULL OR COALESCE(l.grace_until,l.ends_at+interval '3 days') <= now()))
       AND NOT EXISTS (SELECT 1 FROM gymos.subscription_end_alerts a WHERE a.tenant_id=t.id AND a.ends_at=l.ends_at AND a.kind='grace'
                        AND l.cancelled_at IS NULL AND COALESCE(l.grace_until,l.ends_at+interval '3 days') > now())
     ORDER BY (CASE WHEN l.cancelled_at IS NULL AND COALESCE(l.grace_until,l.ends_at+interval '3 days') > now() THEN 0 ELSE 1 END), l.ends_at
     LIMIT 15`
  )).rows as Ended[];
  await client.query('COMMIT');
  return rows;
 }catch(error){
  await client.query('ROLLBACK');
  throw error;
 }finally{client.release();}
}
