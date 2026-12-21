import {createHash} from 'node:crypto';
import {getPool} from '../../../lib/database';
import {reply} from '../../../lib/server-workspace';
import {wakeWppWorker} from '../../../lib/wppconnect';
import {cronAuthorized} from '../../../lib/cron-auth';
import {recordHealth} from '../../../lib/service-incidents';

export const dynamic='force-dynamic';
export const maxDuration=30;

// Uptime alerts reach the platform owner's own phone and nobody else, so the
// number is fixed here instead of coming from the request. They leave through the
// one linked WhatsApp session, using the same outbox the worker already drains.
const ALERT_PHONE='201097905455';
const THROTTLE_MINUTES=30;

export async function POST(request:Request){
 if(!await cronAuthorized(request))return reply({error:'forbidden'},403);
 let body:Record<string,unknown>;
 try{body=await request.json() as Record<string,unknown>;}catch{return reply({error:'invalid'},400);}
 // Only the states the monitor actually sends are accepted. Anything else used to
 // fall through to the "not responding" branch, so a caller that posted {} or lost its
 // state field paged the owner with a false outage on 17 Dec 2026. `mirror` is its own
 // state because a stalled standby mirror is not the site being down, and telling the
 // owner "the site is not responding" while it is answering would be a lie.
 const state=body.state;
 if(state!=='down'&&state!=='slow'&&state!=='test'&&state!=='mirror'&&state!=='deploy'){
  return reply({error:'invalid',expected:'state must be one of down, slow, test, mirror, deploy'},400);
 }
 const slow=state==='slow';
 const test=state==='test';
 const mirror=state==='mirror';
 const deploy=state==='deploy';
 const seconds=Number(body.seconds);
 const detail=Number.isFinite(seconds)&&seconds>0?`${seconds.toFixed(1)}s`:'-';
 const minutes=Number(body.minutes);
 const mirrorAge=Number.isFinite(minutes)&&minutes>=0?`${Math.round(minutes)}`:'-';
 // The public status page reads these incidents; a test alert is not one, and a stalled
 // mirror is not the site being down, so neither of those touches the status page.
 if(!test&&!mirror&&!deploy)await recordHealth(slow?'slow':'down',detail);
 const text=test
  ?'اختبار تنبيه GymEG: هذه رسالة تجربة وليست عطلًا. / GymEG alert test: this is a test message, not an outage.'
  :deploy
  ?`تنبيه: الموقع بيخدم نسخة قديمة (${String(body.build??'').slice(0,12)||'-'}) ورأس main بقى (${String(body.main??'').slice(0,12)||'-'}) من ${mirrorAge} دقيقة — الـpull أو البناء واقف. / GymEG is serving ${String(body.build??'').slice(0,12)||'-'} while main is at ${String(body.main??'').slice(0,12)||'-'}, ${mirrorAge} minutes behind: the pull or the build has stopped.`
  :mirror
  ?`تنبيه: نسخة الاحتياط للمرآة لم تُحدَّث منذ ${mirrorAge} دقيقة. الموقع يعمل. / GymEG standby mirror has not been pushed for ${mirrorAge} minutes. The site itself is up.`
  :slow
  ?`تنبيه: موقع GymEG بطيء الآن (${detail}). / GymEG is slow right now (${detail}).`
  :'تنبيه: موقع GymEG لا يستجيب الآن. / GymEG is not responding right now.';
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
