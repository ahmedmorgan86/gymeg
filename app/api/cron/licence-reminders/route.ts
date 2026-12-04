import {timingSafeEqual} from 'node:crypto';
import {getPool} from '../../../lib/database';
import {readSpaceCore,reply} from '../../../lib/server-workspace';
import {sendCommunityPush} from '../../../lib/web-push';
import {dayAt} from '../../../lib/domain';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {reminderStep,reminderText} from '../../../lib/licence-reminders';

export const maxDuration=60;
const CRON_NAME='licence-reminders';

function secretEquals(presented:string,expected:string){const a=Buffer.from(presented),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);}

/**
 * Daily licence expiry reminders: 7, 3 and 1 day before a paid licence ends the
 * club's owner and managers get one push with the end date and the transfer
 * details. Each step is claimed in gymos.licence_reminders first, so a second run
 * on the same day cannot send it twice.
 */
export async function GET(request:Request){
 const actual=request.headers.get('authorization')??'';
 const expected=process.env.CRON_SECRET;
 if(!expected||!/^Bearer [^\s]{16,}$/.test(actual)||!secretEquals(actual.slice(7),expected))return reply({error:'forbidden'},403);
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

type Due={owner:string;name:string;ends_at:string;step:7|3|1;instapay:string;wallet:string};

async function runDue(){
 const today=dayAt(new Date().toISOString(),'Africa/Cairo');
 const client=await getPool().connect();
 const due:Due[]=[];
 let checked=0;
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.platform','1',true)");
  const settings=(await client.query('SELECT payload FROM gymos.platform_settings LIMIT 1')).rows[0]?.payload as {instapayAddress?:string;walletNumber?:string}|undefined;
  const rows=(await client.query(
   `SELECT t.id AS tenant_id,t.storage_key AS owner,t.name,l.ends_at::text AS ends_at
      FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id
     WHERE l.status='active' AND l.mode IN ('monthly','annual')
       AND l.ends_at IS NOT NULL AND t.name NOT LIKE '[deleted]%'`
  )).rows as {tenant_id:string;owner:string;name:string;ends_at:string}[];
  checked=rows.length;
  for(const row of rows){
   const step=reminderStep(row.ends_at,today);
   if(!step)continue;
   const claimed=await client.query(
    'INSERT INTO gymos.licence_reminders(tenant_id,days,sent_on) VALUES($1,$2,$3::date) ON CONFLICT DO NOTHING',
    [row.tenant_id,step,today]
   );
   if(!claimed.rowCount)continue;
   due.push({owner:row.owner,name:row.name,ends_at:row.ends_at,step,instapay:String(settings?.instapayAddress??''),wallet:String(settings?.walletNumber??'')});
  }
  await client.query('COMMIT');
 }catch(error){
  await client.query('ROLLBACK').catch(()=>{});
  throw error;
 }finally{client.release();}

 let sent=0;
 for(const item of due){
  const text=reminderText(item.step,item.ends_at,{instapay:item.instapay,wallet:item.wallet});
  try{
   const {state}=await readSpaceCore(item.owner);
   for(const branch of state.branches){
    const result=await sendCommunityPush(item.owner,branch.id,'staff',null,'/clubs',`licence-${item.step}-${today}`,{title:state.settings.name||'GymEG',body:text});
    sent+=result.sent;
   }
  }catch{/* a club that cannot be read keeps its claim; the next step is due tomorrow */}
 }
 return {today,checked,due:due.length,sent};
}
