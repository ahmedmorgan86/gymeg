import {createHash} from 'node:crypto';
import {getPool} from '../../../lib/database';
import {reply} from '../../../lib/server-workspace';
import {wakeWppWorker} from '../../../lib/wppconnect';
import {cronAuthorized} from '../../../lib/cron-auth';
import {alertStateOf,alertText} from '../../../lib/uptime-alert-state';

export const dynamic='force-dynamic';
export const maxDuration=30;

// Uptime alerts reach the platform owner's own phone and nobody else, so the
// number is fixed here instead of coming from the request. They leave through the
// one linked WhatsApp session, using the same outbox the worker already drains.
const ALERT_PHONE='201097905455';
const THROTTLE_MINUTES=30;

export async function POST(request:Request){
 if(!await cronAuthorized(request))return reply({error:'forbidden'},403);
 let body:unknown;
 try{body=await request.json() as unknown;}catch{return reply({error:'invalid'},400);}
 // Nothing reaches the alert path until the state is one the caller meant: an empty body used to
 // be read as "down" and message the owner that the site was gone while it was answering 200.
 const verdict=alertStateOf(body);
 if('error' in verdict)return reply({error:'invalid',detail:verdict.error},400);
 const test=verdict.state==='test';
 const text=alertText(verdict.state,(body as {seconds?:unknown}).seconds);
 // One alert per window: the occurrence bucket collides in the outbox unique key,
 // so repeated checks during the same outage cannot queue a second message.
 const bucket=test?`test-${Math.floor(Date.now()/(5*60000))}`:String(Math.floor(Date.now()/(THROTTLE_MINUTES*60000)));
 const client=await getPool().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT set_config('app.messaging_worker','1',true)");
  const session=(await client.query("SELECT owner_id,branch,session_id FROM gymos.whatsapp_provider_connections WHERE provider='wppconnect' AND status='CONNECTED' ORDER BY updated_at DESC LIMIT 1")).rows[0] as {owner_id:string;branch:string;session_id:string}|undefined;
  if(!session){await client.query('COMMIT');return reply({sent:false,reason:'no-session'},200);}
  const id=createHash('sha256').update(JSON.stringify(['uptime-alert',session.owner_id,bucket])).digest('hex');
  const inserted=await client.query(
   `INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload)
    VALUES($1,$2,$3,'uptime','uptime-alert',$4,'pending','wppconnect',$5,'alert',$6)
    ON CONFLICT DO NOTHING`,
   [session.owner_id,id,session.branch,bucket,session.session_id,JSON.stringify({to:ALERT_PHONE,text})]
  );
  await client.query('COMMIT');
  if(!inserted.rowCount)return reply({sent:false,reason:'throttled'},200);
  wakeWppWorker('uptime.alert');
  return reply({sent:true,id},200);
 }catch(error){
  await client.query('ROLLBACK').catch(()=>{});
  throw error;
 }finally{client.release();}
}
