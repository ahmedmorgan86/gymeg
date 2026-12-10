import {getPool} from '../../../lib/database';
import {reply} from '../../../lib/server-workspace';
import {runWhatsApp} from '../../../lib/whatsapp-server';
import {timingSafeEqual} from 'node:crypto';
import {isFirestorePersistence} from '../../../lib/firestore-db';
import {markWhatsAppRun,runWhatsAppFirestore,whatsappOwners} from '../../../lib/firestore-whatsapp';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {noteRefire,staleAttempts} from '../../../lib/otp-attempts';
import {refirePhoneOtp} from '../../../lib/supabase-server-auth';
export const maxDuration=60;
const CRON_NAME='whatsapp';
// Vercel Cron sends Authorization: Bearer $CRON_SECRET when CRON_SECRET is set.
// The legacy Supabase pg_cron job (installed disabled) uses a Vault token that
// the database validates; both mechanisms require a secret, and neither is logged.
function secretEquals(presented:string,expected:string){const a=Buffer.from(presented),b=Buffer.from(expected);return a.length===b.length&&timingSafeEqual(a,b);}
async function legacyTokenValid(presented:string){
  if(!/^[a-f0-9]{64}$/.test(presented))return false;
  try{return Boolean((await getPool().query('SELECT gymos.messaging_cron_valid($1) AS valid',[presented])).rows[0]?.valid);}catch{return false;}
}
export async function GET(request:Request){
  const actual=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]{16,}$/.test(actual))return reply({error:'forbidden'},403);
  const presented=actual.slice(7);
  const cronSecret=process.env.CRON_SECRET;
  const authorized=Boolean(cronSecret&&secretEquals(presented,cronSecret))||!isFirestorePersistence()&&await legacyTokenValid(presented);
  if(!authorized)return reply({error:'forbidden'},403);
  // Every authorized run leaves a trace, so a cron that silently stops firing is
  // visible to the VM fallback instead of looking like a quiet day.
  await cronRunStart(CRON_NAME,cronSource(request));
  try{
    const sent=await runDue();
    const refired=await refireLoginSends();
    await cronRunFinish(CRON_NAME,'ok',{sent});
    return reply({sent,refired});
  }catch(error){
    await cronRunFinish(CRON_NAME,'error',{error:error instanceof Error?error.message:String(error)});
    throw error;
  }
}

/** Login sends the request fired but never finished: re-fire them once or twice. */
async function refireLoginSends():Promise<number>{
  if(isFirestorePersistence())return 0;
  let refired=0;
  try{
    for(const attempt of await staleAttempts()){
      const result=await refirePhoneOtp(attempt.phone);
      await noteRefire(attempt.phone);
      if(result.error)console.warn('[gymeg-otp] refire rejected',{refires:attempt.refires+1,status:result.error.status??0});
      else refired++;
    }
  }catch(error){
    console.warn('[gymeg-otp] refire pass failed',{error:String(error)});
  }
  return refired;
}

async function runDue():Promise<number>{
  if(isFirestorePersistence()){
    let sent=0;const deadline=Date.now()+40000;
    for(const owner of await whatsappOwners()){if(Date.now()>deadline)break;try{sent+=(await runWhatsAppFirestore(owner,undefined,deadline)).sent;await markWhatsAppRun(owner);}catch{/* isolate tenant failures */}}
    return sent;
  }
  const client=await getPool().connect();
  let owners;
  try{await client.query('BEGIN');await client.query("SELECT set_config('app.messaging_worker','1',true)");owners=(await client.query("SELECT owner_id FROM gymos.whatsapp_connections GROUP BY owner_id ORDER BY min(COALESCE(last_run_at,'1970-01-01'::timestamptz)) LIMIT 100")).rows;await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  let sent=0;const deadline=Date.now()+40000;
  // Pulse also covers clubs that only have a linked WPPConnect number (they have no gymos.whatsapp_connections row).
  let pulseOwners=owners;
  try{const pc=await getPool().connect();try{await pc.query('BEGIN');await pc.query("SELECT set_config('app.messaging_worker','1',true)");const more=(await pc.query("SELECT DISTINCT owner_id FROM gymos.whatsapp_provider_connections WHERE provider='wppconnect' AND status='CONNECTED' LIMIT 100")).rows;await pc.query('COMMIT');const seen=new Set(owners.map((o:{owner_id:string})=>o.owner_id));pulseOwners=[...owners,...more.filter((o:{owner_id:string})=>!seen.has(o.owner_id))];}catch{await pc.query('ROLLBACK');}finally{pc.release();}}catch{/* keep the default list */}
  for(const row of pulseOwners){try{await (await import('../../../lib/whatsapp-server')).sweepApprovedPulse(row.owner_id);}catch{/* isolate tenant failures */}}
  for(const row of owners){if(Date.now()>deadline)break;try{sent+=(await runWhatsApp(row.owner_id,undefined,deadline)).sent;await clientUpdate(row.owner_id);}catch{/* isolate tenant failures */}}
  let pulse=0;const pulseDeadline=Date.now()+12000;
  for(const row of pulseOwners){if(Date.now()>pulseDeadline)break;try{pulse+=await (await import('../../../lib/pulse-notify')).notifyPulseUpdates(row.owner_id);}catch{/* isolate tenant failures */}}
  return sent;
}

async function clientUpdate(owner:string){const {withScope}=await import('../../../lib/database');await withScope(owner,c=>c.query('UPDATE gymos.whatsapp_connections SET last_run_at=now() WHERE owner_id=$1',[owner]));}
