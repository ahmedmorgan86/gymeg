import {getPool} from '../../../lib/database';
import {reply} from '../../../lib/server-workspace';
import {runWhatsApp} from '../../../lib/whatsapp-server';
import {timingSafeEqual} from 'node:crypto';
import {isFirestorePersistence} from '../../../lib/firestore-db';
import {markWhatsAppRun,runWhatsAppFirestore,whatsappOwners} from '../../../lib/firestore-whatsapp';
import {cronRunFinish,cronRunStart,cronSource} from '../../../lib/cron-heartbeat';
import {refireStaleAttempts} from '../../../lib/otp-attempts';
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
export async function GET(request:Request){return run(request,false);}
/**
 * The Cloudflare failover worker fires this job every 30 minutes, because GitHub's
 * scheduler fires the workflow a couple of times a day instead. It authenticates with
 * the worker secret the app already shares for its other worker calls, and it is
 * accepted here and only here: POST on this route, with the caller header set. GET,
 * every other route and every other method still require CRON_SECRET exactly as before.
 */
export async function POST(request:Request){return run(request,true);}
async function run(request:Request,workerAllowed:boolean){
  const actual=request.headers.get('authorization')??'';
  if(!/^Bearer [^\s]{16,}$/.test(actual))return reply({error:'forbidden'},403);
  const presented=actual.slice(7);
  const cronSecret=process.env.CRON_SECRET;
  const workerSecret=workerAllowed?process.env.GYMEG_WPP_WORKER_SECRET:undefined;
  const fromWorker=Boolean(workerSecret&&request.headers.get('x-gymeg-caller')==='worker'&&secretEquals(presented,workerSecret));
  const authorized=fromWorker||Boolean(cronSecret&&secretEquals(presented,cronSecret))||!isFirestorePersistence()&&await legacyTokenValid(presented);
  if(!authorized)return reply({error:'forbidden'},403);
  // Every authorized run leaves a trace, so a cron that silently stops firing is
  // visible to the VM fallback instead of looking like a quiet day.
  await cronRunStart(CRON_NAME,fromWorker?'worker':cronSource(request));
  // ?owner= runs one club only. It needs the same cron secret, and it exists so a
  // run can be proved on a test club without touching a real gym's members.
  const owner=new URL(request.url).searchParams.get('owner');
  if(owner!==null&&!/^[A-Za-z0-9._:-]{1,120}$/.test(owner))return reply({error:'invalid'},400);
  try{
    const result=await runDue(owner??undefined);
    // The sales desk's tick rides on this schedule: the same route the VM already calls, so it needs
    // no new workflow and no new token scope. Isolated, so a sales failure cannot affect club sending.
    if(owner===null){
      try{
        const {runSalesTick,salesScopeOwner}=await import('../../../lib/sales-store');
        const salesOwner=await salesScopeOwner();
        if(salesOwner)await runSalesTick(salesOwner);
      }catch{/* the desk's own health route reports it; this route must not log */}
      // Stragglers: an alert the webhook queued but never sent (a crash between the commit and the
      // after() drain) is delivered here. Isolated, so an alert can never affect club sending.
      try{
        const {drainStaffNotifications,ownersWithPendingNotifications}=await import('../../../lib/whatsapp-notify');
        for(const ownerId of await ownersWithPendingNotifications()) await drainStaffNotifications(ownerId).catch(()=>undefined);
      }catch{/* the inbox counter still stands if this fails */}
    }
    await refireLoginSends();
    await cronRunFinish(CRON_NAME,'ok',{sent:result.sent,skipped:result.skipped});
    // The scheduled run keeps its old body; a scoped run also names the clubs it
    // visited and what each one sent, which is what proves a run on a test club.
    // `checked` is the number of clubs the tick actually read, so a run that found nothing to send
 // can be told apart from a run that read nothing at all. last_sent alone cannot say that.
 return reply(owner===null?{checked:result.checked,sent:result.sent,skipped:result.skipped}:result);
  }catch(error){
    await cronRunFinish(CRON_NAME,'error',{error:error instanceof Error?error.message:String(error)});
    throw error;
  }
}

/** Login sends the request fired but never finished: re-fire them once or twice. */
async function refireLoginSends():Promise<number>{
  if(isFirestorePersistence())return 0;
  return refireStaleAttempts(refirePhoneOtp);
}

async function runDue(only?:string):Promise<{sent:number;owners:{owner:string;sent:number}[];skipped:{noConsent:number;phone:number};checked:number}>{
  const perOwner:{owner:string;sent:number}[]=[];
  const skipped={noConsent:0,phone:0};
  // How many clubs the tick actually read, so a quiet run can be told from a run that read nothing.
  let checked=0;
  if(isFirestorePersistence()){
    let sent=0;const deadline=Date.now()+40000;
    for(const owner of await whatsappOwners()){if(only&&owner!==only)continue;checked++;if(Date.now()>deadline)break;try{const r=(await runWhatsAppFirestore(owner,undefined,deadline)).sent;sent+=r;perOwner.push({owner,sent:r});await markWhatsAppRun(owner);}catch{/* isolate tenant failures */}}
    return {sent,owners:perOwner,skipped,checked};
  }
  const client=await getPool().connect();
  let owners;
  try{await client.query('BEGIN');await client.query("SELECT set_config('app.messaging_worker','1',true)");owners=(await client.query("SELECT owner_id FROM gymos.whatsapp_connections WHERE ($1::text IS NULL OR owner_id=$1) GROUP BY owner_id ORDER BY min(COALESCE(last_run_at,'1970-01-01'::timestamptz)) LIMIT 100",[only??null])).rows;await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
  let sent=0;const deadline=Date.now()+40000;
  // Pulse also covers clubs that only have a linked WPPConnect number (they have no gymos.whatsapp_connections row).
  let pulseOwners=owners;
  try{const pc=await getPool().connect();try{await pc.query('BEGIN');await pc.query("SELECT set_config('app.messaging_worker','1',true)");const more=(await pc.query("SELECT DISTINCT owner_id FROM gymos.whatsapp_provider_connections WHERE provider='wppconnect' AND status='CONNECTED' AND ($1::text IS NULL OR owner_id=$1) LIMIT 100",[only??null])).rows;await pc.query('COMMIT');const seen=new Set(owners.map((o:{owner_id:string})=>o.owner_id));pulseOwners=[...owners,...more.filter((o:{owner_id:string})=>!seen.has(o.owner_id))];}catch{await pc.query('ROLLBACK');}finally{pc.release();}}catch{/* keep the default list */}
  for(const row of pulseOwners){try{await (await import('../../../lib/whatsapp-server')).sweepApprovedPulse(row.owner_id);}catch{/* isolate tenant failures */}}
  for(const row of owners){if(Date.now()>deadline)break;checked++;try{const res=await runWhatsApp(row.owner_id,undefined,deadline);const n=res.sent;for(const s of (res as {skipped?:{reason:string}[]}).skipped??[]){if(s.reason==='phone')skipped.phone++;else skipped.noConsent++;}sent+=n;perOwner.push({owner:row.owner_id,sent:n});await clientUpdate(row.owner_id);}catch{/* isolate tenant failures */}}
  let pulse=0;const pulseDeadline=Date.now()+12000;
  for(const row of pulseOwners){if(Date.now()>pulseDeadline)break;try{pulse+=await (await import('../../../lib/pulse-notify')).notifyPulseUpdates(row.owner_id);}catch{/* isolate tenant failures */}}
  return {sent,owners:perOwner,skipped,checked};
}

async function clientUpdate(owner:string){const {withScope}=await import('../../../lib/database');await withScope(owner,c=>c.query('UPDATE gymos.whatsapp_connections SET last_run_at=now() WHERE owner_id=$1',[owner]));}
