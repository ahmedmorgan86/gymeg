import {automatedWhatsAppAllowed,quietWindowFor} from './whatsapp-quiet-hours';
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {displayDate} from './display-date.ts';
import {getPool,withScope} from './database';
import {readSpaceCore} from './server-workspace';
import {readWhatsAppJobPage} from './whatsapp-job-page';
import {isFirestorePersistence} from './firestore-db';
import {wakeWppWorker} from './wppconnect';
import {deadlineScope,enqueueWhatsAppPage,remaining,WhatsAppDeferred} from './whatsapp-demand-run';
import {dueMessages,dueMessagesReport,whatsappRule,whatsappPhone,templateMessage,type WhatsAppSkip} from './whatsapp';
import {STUB_POLICY_BODIES,defaultWhatsApp,LEGACY_DUMMY_BODY,localizeWhatsAppTemplate,manualWhatsAppDue,whatsAppText} from './manual-whatsapp';
import {dayAt} from './domain';
import {consentFromClubState,consentFromRow} from './whatsapp-consent';
import {normalizeLicense} from './commercial';
import {clubAllows} from './plan-features';
import {licenseState,type License} from './licensing';
const demandWhatsAppReads=()=>process.env.GYMOS_WHATSAPP_READS==='1'&&!isFirestorePersistence();
async function latestJob(owner:string,rule:Parameters<typeof dueMessages>[1],memberId:string,occurrence:string,now:string,deadline:number){
 if(demandWhatsAppReads()){
  const page=await readWhatsAppJobPage(deadlineScope(withScope,deadline),{owner,rule,now,memberId});
  if(page.status!=='ok')throw new WhatsAppDeferred(page.reason);
  return page.jobs.find(j=>j.member===memberId&&j.occurrence===occurrence)??null;
 }
 const {state}=await readSpaceCore(owner);return dueMessages(state,rule,now).find(j=>j.member===memberId&&j.occurrence===occurrence)??null;
}
type ClubWindow = { start: string | null; end: string | null; timezone: string | null };

export async function runWhatsApp(owner:string,branch?:string,deadline=Date.now()+40000){const demand=demandWhatsAppReads(),scope=(demand?deadlineScope(withScope,deadline):withScope) as typeof withScope;let deferred=false;const legacyState=demand?undefined:(await readSpaceCore(owner)).state;/* The demand-scoped path never reads the whole club state, so the club's own sending window is read here as three small fields, by primary key. A failure is not a reason to send at any hour: the run defers instead. */let clubWindow:ClubWindow|undefined;if(demand){try{clubWindow=await scope(owner,async c=>(await c.query("SELECT payload::jsonb #>> '{settings,whatsappQuietHours,start}' AS start, payload::jsonb #>> '{settings,whatsappQuietHours,end}' AS end, payload::jsonb #>> '{settings,timezone}' AS timezone FROM gymos.gym_states WHERE user_id=$1",[owner])).rows[0]) as ClubWindow;}catch{throw new WhatsAppDeferred('window-unavailable');}}const quietWindow=demand?quietWindowFor({whatsappQuietHours:{start:clubWindow?.start,end:clubWindow?.end}}):quietWindowFor(legacyState?.settings);const quietTimezone=demand?(clubWindow?.timezone??undefined):legacyState?.settings.timezone;const allowed=await scope(owner,async c=>{const l=(await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1',[owner])).rows[0] as License|undefined;return !l||licenseState(normalizeLicense(l)).writable;});if(!allowed)return{sent:0,blocked:true};if(!(await clubAllows(owner,'whatsappAutomation')))return{sent:0,blocked:true};let rules:{payload:unknown}[];try{rules=await scope(owner,async c=>(await c.query(demand?"SELECT r.payload FROM gymos.whatsapp_rules r LEFT JOIN gymos.whatsapp_scan_cursor sc ON sc.owner_id=r.owner_id AND sc.rule_id=r.id::text WHERE r.owner_id=$1 AND ($2::text IS NULL OR r.branch=$2) ORDER BY sc.updated_at ASC NULLS FIRST,r.id":"SELECT payload FROM gymos.whatsapp_rules WHERE owner_id=$1 AND ($2::text IS NULL OR branch=$2)",[owner,branch??null])).rows);}catch{return{sent:0,deferred:true};}
 const enumerationDeadline=demand?Math.min(deadline-10000,Date.now()+10000):deadline;let sent=0;const skipped:WhatsAppSkip[]=[];const queue=[...rules];while(queue.length){const row=queue.shift()!;if(demand&&Date.now()>=enumerationDeadline){deferred=true;break;}const parsed=whatsappRule.safeParse(row.payload);if(!parsed.success)continue;const rule=parsed.data;
  if(demand){try{const page=await enqueueWhatsAppPage(withScope,{owner,rule,now:new Date().toISOString(),deadline:enumerationDeadline});if(page.more)queue.push(row);}catch{deferred=true;}continue;}
  const dueAt=new Date().toISOString();const plan=dueMessagesReport(legacyState!,rule,dueAt);skipped.push(...plan.skipped);for(const job of plan.jobs){const id=createHash('sha256').update(JSON.stringify([owner,rule.id,job.member,job.occurrence])).digest('hex');const wppConn=await withScope(owner,async c=>{try{return(await c.query("SELECT provider,session_id FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND branch=$2 AND provider='wppconnect'",[owner,rule.branch])).rows[0] as {provider:string;session_id:string}|undefined;}catch{return undefined;}});if(wppConn){const mem=legacyState!.members.find(x=>x.id===job.member);const ruleBody=rule.messageText&&rule.kind==='policy'&&STUB_POLICY_BODIES.includes(rule.messageText.trim())?defaultWhatsApp('policy',mem?.waLang!=='en'):rule.messageText;const fallbackText=ruleBody?ruleBody.replaceAll('{name}',mem?.name??'').replaceAll('{gym}',legacyState!.settings.name).replaceAll('{expires}',displayDate(mem?.expires??'')).replaceAll('{branch}',rule.branch):job.parameters.join(' · ');await withScope(owner,c=>c.query("INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload) VALUES($1,$2,$3,$4,$5,$6,'pending','wppconnect',$7,'rule',$8) ON CONFLICT DO NOTHING",[owner,id,rule.branch,job.member,rule.id,job.occurrence,wppConn.session_id,JSON.stringify({to:job.to,text:fallbackText,rule,parameters:job.parameters,source:'automation',dueAt})]));}else{await withScope(owner,c=>c.query("INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,payload) VALUES($1,$2,$3,$4,$5,$6,'pending',$7) ON CONFLICT DO NOTHING",[owner,id,rule.branch,job.member,rule.id,job.occurrence,JSON.stringify({to:job.to,rule,parameters:job.parameters,dueAt})]));}}}
 if(!demand)await syncManualRemindersToWppOutbox(owner,branch).catch(()=>({enqueued:0}));

 for(let i=0;i<20&&Date.now()<deadline&&automatedWhatsAppAllowed(Date.now(),quietTimezone,quietWindow);i++){const job=await scope(owner,async c=>{const selected=(await c.query("SELECT * FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND status='pending' AND COALESCE(provider,'meta')='meta' AND ($2::text IS NULL OR branch=$2) ORDER BY updated_at FOR UPDATE SKIP LOCKED LIMIT 1",[owner,branch??null])).rows[0];if(!selected)return null;const connection=(await c.query('SELECT * FROM gymos.whatsapp_connections WHERE owner_id=$1 AND branch=$2',[owner,selected.branch])).rows[0];if(!connection)return null;await c.query("UPDATE gymos.whatsapp_outbox SET status='sending',updated_at=now() WHERE owner_id=$1 AND id=$2",[owner,selected.id]);return{...selected,connection};});if(!job)break;const dueAt=typeof job.payload?.dueAt==='string'?job.payload.dueAt:new Date(job.updated_at??Date.now()).toISOString();let status='unknown',provider:string|null=null,error:string|null=null,attempted=false;try{if(demand)remaining(deadline);const phoneDigest=whatsappPhoneDigest(String(job.payload?.to??''));const optedOut=phoneDigest?await scope(owner,async c=>(await c.query('SELECT gymos.whatsapp_opted_out($1,$2) AS out',[owner,phoneDigest])).rows[0]?.out===true):false;const currentRule=await scope(owner,async c=>(await c.query('SELECT payload FROM gymos.whatsapp_rules WHERE owner_id=$1 AND id=$2',[owner,job.rule_id])).rows[0]);const parsedRule=currentRule?whatsappRule.safeParse(currentRule.payload):null;const due=parsedRule?.success&&parsedRule.data.branch===job.branch?await latestJob(owner,parsedRule.data,job.member_id,job.occurrence,dueAt,deadline):null;if(optedOut||!due||due.to!==job.payload.to||!currentRule?.payload.enabled){/* A cancelled row is not silence: it says which of the four reasons it was, so a reminder that did not go out can be seen and explained instead of leaving an empty error. */status='cancelled';error=optedOut?'cancelled_opted_out':!currentRule?.payload.enabled?'cancelled_rule_disabled':due&&due.to!==job.payload.to?'cancelled_number_changed':'cancelled_not_due';}else{const token=await scope(owner,async c=>(await c.query('SELECT gymos.messaging_decrypt($1,$2) AS token',[job.branch,job.connection.token_cipher])).rows[0].token);const sendTimeout=demand?Math.min(15000,remaining(deadline)-2000):15000;if(sendTimeout<1)throw new WhatsAppDeferred('settlement-reserve');if(!automatedWhatsAppAllowed(Date.now(),quietTimezone,quietWindow))throw new WhatsAppDeferred('quiet-hours');attempted=true;const r=await fetch('https://graph.facebook.com/'+job.connection.api_version+'/'+job.connection.phone_id+'/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(templateMessage(whatsappRule.parse(currentRule.payload),due!.to,due!.parameters)),signal:AbortSignal.timeout(sendTimeout)});const d=await r.json();if(r.ok&&typeof d.messages?.[0]?.id==='string'){status='sent';provider=d.messages[0].id;sent++;}else{status='failed';error='provider_'+String(d.error?.code??r.status).slice(0,30);}}}catch(e){if(!attempted&&(demand||e instanceof WhatsAppDeferred&&e.reason==='quiet-hours')){status='pending';error='deferred_'+(e instanceof WhatsAppDeferred?e.reason:'read-unavailable');deferred=true;}else{error='delivery_unconfirmed_do_not_retry_automatically';}}await (demand?deadlineScope(withScope,Date.now()+2000):withScope)(owner,c=>c.query("UPDATE gymos.whatsapp_outbox SET status=$3,provider_id=$4,error=$5,payload=CASE WHEN $3::text='pending' THEN jsonb_set(payload,'{dueAt}',to_jsonb($6::text)) ELSE payload END,updated_at=now() WHERE owner_id=$1 AND id=$2",[owner,job.id,status,provider,error,dueAt]));}
 if(demand&&Date.now()>=deadline)deferred=true;
 // A crashed sender may have delivered. Never retry these automatically.
 await (demand?deadlineScope(withScope,Date.now()+2000):withScope)(owner,c=>c.query("UPDATE gymos.whatsapp_outbox SET status='unknown',error='delivery_unconfirmed',updated_at=now() WHERE owner_id=$1 AND status='sending' AND updated_at<now()-interval '10 minutes'",[owner]));return demand?{sent,deferred,skipped}: {sent,skipped};}

// B11: signed inbound webhook helpers. Secrets stay in server-only env vars
// and are never included in responses or logs.
type WebhookQuery=(sql:string,params:unknown[])=>Promise<{rows:Record<string,unknown>[]}>;
function constantTimeEqual(a:string,b:string){return timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());}
export function verifyWebhookToken(token:string|null){const expected=process.env.GYMEG_WHATSAPP_WEBHOOK_VERIFY_TOKEN;return !!token&&token.length<=512&&!!expected&&constantTimeEqual(token,expected);}
export function verifyWebhookSignature(raw:Uint8Array|string,header:string|null,secret:string){if(!header||!secret)return false;const match=/^sha256=([a-f0-9]{64})$/i.exec(header);if(!match)return false;return constantTimeEqual(match[1].toLowerCase(),createHmac('sha256',secret).update(raw).digest('hex'));}
export function whatsappPhoneDigest(raw:string){const normalized=whatsappPhone(raw);return normalized?createHash('sha256').update(normalized).digest('hex'):null;}
export function webhookEventKey(...parts:string[]){return createHash('sha256').update(parts.join('|')).digest('hex');}
export async function whatsappOptedOut(owner:string,phoneHash:string){return withScope(owner,async c=>(await c.query('SELECT gymos.whatsapp_opted_out($1,$2) AS out',[owner,phoneHash])).rows[0]?.out===true);}
async function webhookEffect(query:WebhookQuery,sql:string,params:unknown[]){const rows=(await query(sql,params)).rows;return rows[0]?.applied===true;}
export async function consumeWhatsAppWebhook(payload:unknown,query:WebhookQuery=async(sql,params)=>({rows:(await getPool().query(sql,params)).rows as Record<string,unknown>[]})){
  const result={optouts:0,statuses:0,duplicates:0,ignored:0};
  if(!payload||typeof payload!=='object'||Array.isArray(payload))return result;
  const root=payload as {object?:unknown;entry?:unknown};
  if(root.object!=='whatsapp_business_account'||!Array.isArray(root.entry))return result;
  for(const entry of root.entry.slice(0,50)){
    if(!entry||typeof entry!=='object')continue;
    const changes=(entry as {changes?:unknown}).changes;
    if(!Array.isArray(changes))continue;
    for(const change of changes.slice(0,50)){
      if(!change||typeof change!=='object'||(change as {field?:unknown}).field!=='messages')continue;
      const value=(change as {value?:unknown}).value;
      if(!value||typeof value!=='object'||Array.isArray(value))continue;
      const v=value as {metadata?:{phone_number_id?:unknown};messages?:unknown;statuses?:unknown};
      const phoneId=typeof v.metadata?.phone_number_id==='string'&&/^[0-9]{5,30}$/.test(v.metadata.phone_number_id)?v.metadata.phone_number_id:null;
      for(const message of Array.isArray(v.messages)?v.messages.slice(0,200):[]){
        if(!message||typeof message!=='object')continue;
        const text=(message as {text?:{body?:unknown}}).text?.body;
        if(typeof text!=='string'||!/^(stop|unsubscribe|cancel|end)$/i.test(text.trim()))continue;
        const from=(message as {from?:unknown}).from,phoneHash=typeof from==='string'?whatsappPhoneDigest(from):null;
        if(!phoneHash){result.ignored++;continue;}
        const id=(message as {id?:unknown}).id;
        const key=typeof id==='string'&&id.length>0&&id.length<=255?webhookEventKey('optout',id):webhookEventKey('optout',phoneId??'',phoneHash,String((message as {timestamp?:unknown}).timestamp??''));
        if(await webhookEffect(query,'SELECT gymos.whatsapp_webhook_stop($1,$2,$3) AS applied',[phoneId,phoneHash,key]))result.optouts++;else result.duplicates++;
      }
      for(const status of Array.isArray(v.statuses)?v.statuses.slice(0,200):[]){
        if(!status||typeof status!=='object')continue;
        const id=(status as {id?:unknown}).id,state=(status as {status?:unknown}).status;
        if(typeof id!=='string'||id.length===0||id.length>255||typeof state!=='string'||!['sent','delivered','read','failed'].includes(state)){result.ignored++;continue;}
        if(await webhookEffect(query,'SELECT gymos.whatsapp_webhook_status($1,$2,$3) AS applied',[id,state,webhookEventKey('status',id,state)]))result.statuses++;else result.duplicates++;
      }
    }
  }
  return result;
}

export async function syncManualRemindersToWppOutbox(owner: string, branch?: string, nowIso = new Date().toISOString(), ar = true) {
  if (isFirestorePersistence()) return { enqueued: 0 };
  const connections = await withScope(owner, async (c) => {
    const l = (await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1', [owner])).rows[0] as License | undefined;
    if (l && !licenseState(normalizeLicense(l)).writable) return [];
    return (
      await c.query(
        `SELECT branch, session_id FROM gymos.whatsapp_provider_connections
         WHERE owner_id = $1 AND provider = 'wppconnect' AND status = 'CONNECTED'
           AND ($2::text IS NULL OR branch = $2)`,
        [owner, branch ?? null]
      )
    ).rows as Array<{ branch: string; session_id: string }>;
  });
  if (!connections.length) return { enqueued: 0 };

  const { state } = await readSpaceCore(owner);
  const today = dayAt(nowIso, state.settings.timezone);
  let enqueued = 0;

  for (const conn of connections) {
    const due = manualWhatsAppDue(state, conn.branch, nowIso);
    for (const item of due) {
      const member = state.members.find((m) => m.id === item.member);
      // Consent is opt-in: a member who never answered is not a member who agreed.
      if (!member || member.archived || member.demo || member.whatsapp?.enabled !== true) continue;
      const to = whatsappPhone(member.phone);
      if (!to) continue;
      const digest = whatsappPhoneDigest(to);
      if (digest && (await whatsappOptedOut(owner, digest))) continue;

      const mar = member.waLang ? member.waLang === 'ar' : ar;
      const tmplObj = state.manualWhatsApp?.find((t) => t.id === item.template && t.branch === conn.branch);
      const rawTmpl =
        tmplObj && tmplObj.body.trim() !== LEGACY_DUMMY_BODY
          ? tmplObj
          : { body: defaultWhatsApp(item.kind, mar), name: tmplObj?.name ?? item.name, kind: item.kind };
      const tmpl = localizeWhatsAppTemplate(rawTmpl, mar);
      const text = whatsAppText(state, member, tmpl, nowIso, mar);
      const id = createHash('sha256')
        .update(JSON.stringify(['manual-auto', owner, conn.branch, item.template, item.member, today]))
        .digest('hex');

      const inserted = await withScope(owner, async (c) => {
        const res = await c.query(
          `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
           VALUES($1, $2, $3, $4, $5, $6, 'pending', 'wppconnect', $7, 'rule', $8)
           ON CONFLICT (owner_id, rule_id, member_id, occurrence) DO UPDATE
             SET status = 'pending', error = NULL, error_code = NULL, attempted_at = NULL, scheduled_at = now()
             WHERE gymos.whatsapp_outbox.status = 'failed'
               AND gymos.whatsapp_outbox.error_code IN ('wpp_404', 'wpp_502', 'wpp_503')
               AND gymos.whatsapp_outbox.attempted_at < (SELECT last_connected_at FROM gymos.whatsapp_provider_connections WHERE owner_id = $1 AND provider = 'wppconnect' AND branch = $3)`,
          [owner, id, conn.branch, item.member, item.template, today, conn.session_id, JSON.stringify({ to, text, kind: item.kind, source: 'automation' })]
        );
        return res.rowCount ?? 0;
      });
      enqueued += inserted;
    }
  }
  if (enqueued > 0) wakeWppWorker('manualReminders');
  return { enqueued };
}

// Pulse approval -> one WhatsApp message in the outbox. Called only after the club approved the item in the
// Pulse page. Nothing is queued unless the item is approved, the club has a CONNECTED WhatsApp number and the
// member can be messaged (not archived, not a demo member, WhatsApp not switched off, valid phone, no opt-out).
// The row id and the UNIQUE(owner,rule,member,occurrence) key make a repeat call a no-op.
export async function enqueuePulseWhatsApp(owner: string, branch: string, pulseId: string, nowIso = new Date().toISOString(), ar = true): Promise<{ enqueued: number; reason?: string }> {
  if (isFirestorePersistence()) return { enqueued: 0, reason: 'unsupported' };
  if (!(await clubAllows(owner, 'whatsappAutomation'))) return { enqueued: 0, reason: 'plan' };
  const connection = await withScope(owner, async (c) => {
    const l = (await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1', [owner])).rows[0] as License | undefined;
    if (l && !licenseState(normalizeLicense(l)).writable) return null;
    return (
      (
        await c.query(
          `SELECT session_id FROM gymos.whatsapp_provider_connections
           WHERE owner_id = $1 AND provider = 'wppconnect' AND status = 'CONNECTED' AND branch = $2
           ORDER BY session_id LIMIT 1`,
          [owner, branch]
        )
      ).rows[0] as { session_id: string } | undefined
    ) ?? null;
  });
  if (!connection) return { enqueued: 0, reason: 'noConnection' };
  const { state } = await readSpaceCore(owner);
  const pulse = state.pulse.find((p) => p.id === pulseId && p.branch === branch);
  if (!pulse || pulse.status !== 'approved') return { enqueued: 0, reason: 'notApproved' };
  const member = state.members.find((m) => m.id === pulse.member);
  if (!member || member.archived || member.demo || member.branch !== branch || member.whatsapp?.enabled !== true) return { enqueued: 0, reason: 'memberNotEligible' };
  const to = whatsappPhone(member.phone);
  if (!to) return { enqueued: 0, reason: 'noPhone' };
  const digest = whatsappPhoneDigest(to);
  if (digest && (await whatsappOptedOut(owner, digest))) return { enqueued: 0, reason: 'optedOut' };
  const kind = pulse.rule === 'gap' ? 'absence' : pulse.rule;
  const custom = state.manualWhatsApp?.find((t) => t.branch === branch && t.kind === kind && t.enabled && t.body.trim() !== LEGACY_DUMMY_BODY);
  const mar = member.waLang ? member.waLang === 'ar' : ar;
  const template = localizeWhatsAppTemplate(custom ?? { body: defaultWhatsApp(kind, mar), name: 'Pulse', kind }, mar);
  const text = whatsAppText(state, member, template, nowIso, mar);
  const id = createHash('sha256').update(JSON.stringify(['pulse-approved', owner, branch, pulse.id])).digest('hex');
  const already = await withScope(owner, async (c) =>
    (await c.query(
      `SELECT 1 FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND rule_id LIKE 'pulse:%' AND payload->>'to'=$2 AND id<>$3 AND updated_at > now() - interval '24 hours' LIMIT 1`,
      [owner, to, id]
    )).rowCount
  );
  if (already) return { enqueued: 0, reason: 'recentlyMessaged' };
  const inserted = await withScope(owner, async (c) => {
    const res = await c.query(
      `INSERT INTO gymos.whatsapp_outbox(owner_id, id, branch, member_id, rule_id, occurrence, status, provider, session_id, message_type, payload)
       VALUES($1, $2, $3, $4, $5, $6, 'pending', 'wppconnect', $7, 'rule', $8)
       ON CONFLICT DO NOTHING`,
      [owner, id, branch, member.id, 'pulse:' + pulse.rule, pulse.id, connection.session_id, JSON.stringify({ to, text, kind, pulse: pulse.id, source: 'automation' })]
    );
    return res.rowCount ?? 0;
  });
  if (inserted > 0) wakeWppWorker('pulseApproved');
  return { enqueued: inserted };
}

// Queues Pulse items the club approved whose message never reached the outbox (for example a failed background
// step). Idempotent: the outbox id is derived from the Pulse id. Only items approved in the last 2 days.
export async function sweepApprovedPulse(owner: string): Promise<number> {
  if (isFirestorePersistence()) return 0;
  // Only the approved Pulse items, not the club.
  //
  // This used to call readSpaceCore(owner), which reads every collection and every state of the
  // club, and the WhatsApp worker calls it on its auto-sync tick. Measured on the served build on
  // 15 December: 6 worker pulls in five minutes moved 4.4 MB, about 750 KB each, and this sweep
  // was the read inside them. The question it asks is one indexed query.
  //
  // The filter is the same one the loop applied: approved, a decidedDay that exists, and a
  // decidedDay no older than the two-day cutoff. A row whose payload carries no branch is
  // skipped, exactly as state.pulse[].branch being undefined made enqueuePulseWhatsApp a no-op
  // before, so the sweep's behaviour does not change.
  const cutoff = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  const rows = await withScope(owner, async (c) => (
    await c.query(
      `SELECT payload->>'id' AS id, payload->>'branch' AS branch
         FROM gymos.gym_entities
        WHERE owner_id = $1
          AND collection = 'pulse'
          AND payload->>'status' = 'approved'
          AND payload->>'decidedDay' IS NOT NULL
          AND payload->>'decidedDay' >= $2`,
      [owner, cutoff]
    )
  ).rows) as { id: string | null; branch: string | null }[];
  let enqueued = 0;
  for (const row of rows) {
    if (!row.id || !row.branch) continue;
    try { enqueued += (await enqueuePulseWhatsApp(owner, row.branch, row.id)).enqueued; } catch { /* isolate */ }
  }
  return enqueued;
}

/** Whether this member agreed to receive WhatsApp messages. One indexed row instead of the whole
 * club: the manual send asks this one question, and reading every collection to answer it is what
 * made the button take seconds. When the row cannot answer, the full state answers instead, so the
 * decision is the one the route made before. */
export async function memberWhatsAppEnabled(owner:string,memberId:string):Promise<boolean>{
  if(!isFirestorePersistence()){
    try{
      const row=await withScope(owner,async c=>(await c.query(
        `SELECT payload #>> '{whatsapp,enabled}' AS enabled
           FROM gymos.gym_entities
          WHERE owner_id = $1 AND collection = 'members' AND entity_id = $2
          LIMIT 1`,[owner,memberId])).rows[0]) as {enabled:string|null}|undefined;
      const decided=consentFromRow(row?.enabled);
      if(decided!==null)return decided;
    }catch{/* the full read below still answers it */}
  }
  const {state}=await readSpaceCore(owner);
  return consentFromClubState(state as {members?:{id:string;whatsapp?:{enabled?:boolean}}[]},memberId);
}
