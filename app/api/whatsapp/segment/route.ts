import {z} from 'zod';
import {context,readSpaceCore,reply,sameOrigin} from '../../../lib/server-workspace';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {withScope} from '../../../lib/database';
import {licenseState} from '../../../lib/licensing';
import {normalizeLicense} from '../../../lib/commercial';
import {clubAllows} from '../../../lib/plan-features';
import {whatsappOptedOut,whatsappPhoneDigest} from '../../../lib/whatsapp-server';
import {wakeWppWorker} from '../../../lib/wppconnect';
import {dayAt} from '../../../lib/domain';
import {segmentMessage} from '../../../lib/segments';
import {SEGMENT_OUTBOX_INSERT,SEGMENT_SEND_MAX,SEGMENT_SEND_TEXT_MAX,segmentBatchKey,segmentDailyRemaining,segmentOutboxId,segmentOutboxParams,segmentRecipients,segmentSendDecision,segmentSendText} from '../../../lib/segment-send';

export const dynamic='force-dynamic';
export const runtime='nodejs';

const idText=z.string().min(1).max(250);
const bodySchema=z.object({
 branch:idText,
 segment:z.enum(['all','male','female','unspecified']),
 text:z.string().min(1).max(SEGMENT_SEND_TEXT_MAX),
 confirmLarge:z.boolean().optional(),
}).strict();

type Editor=NonNullable<Awaited<ReturnType<typeof context>>>;
/** Who is calling, before anything else. An anonymous request is refused with 403 before it can
 *  learn from a 400 whether its parameters were well formed. */
async function requireEditor(request:Request):Promise<Editor>{
 const ctx=await context();
 if(!ctx||!['owner','manager'].includes(ctx.role))throw Error('forbidden');
 assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));
 return ctx;
}
async function access(request:Request,branch:string,known?:Editor){
 const ctx=known??await requireEditor(request);
 const {state}=await readSpaceCore(ctx.owner);
 if(!state.branches.some(b=>b.id===branch)||(ctx.branches&&!ctx.branches.includes(branch)))throw Error('forbidden');
 return {ctx,state};
}

/** A failure the club can act on keeps its code; anything else is logged here with its
 *  reason so a thrown statement stays diagnosable instead of collapsing into one generic banner. */
const fail=(e:unknown)=>{
 const forbidden=e instanceof Error&&e.message==='forbidden';
 if(!forbidden)console.error('segment-send failed:',e instanceof Error?e.message:String(e));
 return reply({error:forbidden?'forbidden':'invalid'},forbidden?403:400);
};

/** Progress of one segment send: how many messages are queued, out, sent or failed.
 *  Status only. No phone numbers, no provider errors. */
export async function GET(request:Request){
 try{
  const ctx=await requireEditor(request);
  const q=new URL(request.url).searchParams,branch=q.get('branch')??'',batch=q.get('batch')??'';
  if(!branch||!batch||!/^[0-9a-f]{32}$/.test(batch))return reply({error:'invalid'},400);
  await access(request,branch,ctx);
  const rows=await withScope(ctx.owner,async c=>(await c.query("SELECT status,count(*)::int AS n FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND branch=$2 AND rule_id=$3 GROUP BY status",[ctx.owner,branch,'segment:'+batch])).rows as {status:string;n:number}[]);
  const counts:{pending:number;sending:number;sent:number;failed:number;cancelled:number;unknown:number;total:number}={pending:0,sending:0,sent:0,failed:0,cancelled:0,unknown:0,total:0};
  for(const row of rows){
   const key=(['pending','sending','sent','failed','cancelled'] as const).find(k=>k===row.status)??'unknown';
   counts[key]+=Number(row.n)||0;
   counts.total+=Number(row.n)||0;
  }
  return reply({batch,counts});
 }catch(e){return fail(e);}
}

/** Queue one message per member of the chosen segment over the club's own WhatsApp connection.
 *  Recipients are resolved here, not in the browser. The same segment, text and day produce the
 *  same rows, so pressing send twice cannot send twice. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 try{
  const ctx=await requireEditor(request);
  const raw=await request.text();if(raw.length>4000)return reply({error:'limit'},413);
  const body=bodySchema.parse(JSON.parse(raw));
  const text=segmentSendText(body.text);
  if(!text)return reply({error:'invalid'},400);
  const {state}=await access(request,body.branch,ctx);
  if(!(await clubAllows(ctx.owner,'whatsappAutomation')))return reply({error:'plan'},403);

  const members=state.members.filter(m=>m.branch===body.branch);
  const {recipients,skipped}=segmentRecipients(members,body.segment);
  if(!recipients.length)return reply({error:'noRecipients',skipped,recipients:0},409);

  const today=dayAt(new Date().toISOString(),state.settings.timezone);
  const batch=segmentBatchKey({owner:ctx.owner,branch:body.branch,segment:body.segment,text,day:today});

  const connection=await withScope(ctx.owner,async c=>{
   const l=(await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1',[ctx.owner])).rows[0];
   if(l&&!licenseState(normalizeLicense(l)).writable)return 'license' as const;
   return ((await c.query("SELECT session_id,daily_limit,sent_today,sent_day FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND provider='wppconnect' AND status='CONNECTED' AND branch=$2 ORDER BY session_id LIMIT 1",[ctx.owner,body.branch])).rows[0] as {session_id:string;daily_limit:number|null;sent_today:number|null;sent_day:string|null}|undefined)??null;
  });
  if(connection==='license')return reply({error:'license'},403);
  if(!connection)return reply({error:'noConnection'},409);

  // Consent is checked here and again by the worker before it sends anything.
  const digests=recipients.map(r=>whatsappPhoneDigest(r.to));
  const optedOut=new Set(await withScope(ctx.owner,async c=>{
   const rows=(await c.query('SELECT d FROM unnest($2::text[]) AS d WHERE d IS NOT NULL AND gymos.whatsapp_opted_out($1,d)',[ctx.owner,digests])).rows as {d:string}[];
   return rows.map(r=>r.d);
  }));
  const deliverable=recipients.filter((r,i)=>!digests[i]||!optedOut.has(digests[i]!));
  const refused=recipients.length-deliverable.length;

  const remaining=segmentDailyRemaining({limit:Number(connection.daily_limit??250),sentToday:Number(connection.sent_today??0),sentDay:String(connection.sent_day??''),today});
  const decision=segmentSendDecision({recipients:deliverable.length,remaining,confirmed:body.confirmLarge===true});
  if(decision!=='ok'){
   const status=decision==='noRecipients'?409:decision==='dailyLimit'?429:409;
   return reply({error:decision,recipients:deliverable.length,remaining,skipped:{...skipped,optedOut:refused}},status);
  }

  const rows=deliverable.map(r=>({
   id:segmentOutboxId(batch,r.memberId),
   memberId:r.memberId,
   phone:r.to,
   text:segmentMessage(text,{name:r.name}),
  }));
  const queued=await withScope(ctx.owner,async c=>{
   const res=await c.query(SEGMENT_OUTBOX_INSERT,segmentOutboxParams({owner:ctx.owner,branch:body.branch,batch,day:today,sessionId:connection.session_id??null,rows}));
   return res.rowCount??0;
  });
  if(queued>0)wakeWppWorker('segmentSend');
  return reply({ok:true,status:queued>0?'queued':'duplicate',batch,queued,recipients:deliverable.length,remaining,skipped:{...skipped,optedOut:refused}});
 }catch(e){return fail(e);}
}
