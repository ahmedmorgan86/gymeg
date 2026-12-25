import {createHash} from 'node:crypto';
import {z} from 'zod';
import {context,readSpaceCore,reply,sameOrigin} from '../../../lib/server-workspace';
import {assertRequestTenant} from '../../../lib/request-tenant';
import {withScope} from '../../../lib/database';
import {licenseState} from '../../../lib/licensing';
import {normalizeLicense} from '../../../lib/commercial';
import {clubAllows} from '../../../lib/plan-features';
import {whatsappPhone} from '../../../lib/whatsapp';
import {whatsappOptedOut,whatsappPhoneDigest} from '../../../lib/whatsapp-server';
import {wakeWppWorker} from '../../../lib/wppconnect';
import {siteOrigin} from '../../../lib/seo';
import {invoiceMessage,invoiceView,signInvoiceLink} from '../../../lib/invoice-link';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const idText=z.string().min(1).max(250);
const bodySchema=z.object({branch:idText,invoice:idText,lang:z.enum(['ar','en']).optional()}).strict();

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
const fail=(e:unknown)=>reply({error:e instanceof Error&&e.message==='forbidden'?'forbidden':'invalid'},e instanceof Error&&e.message==='forbidden'?403:400);

/** What was already sent for one invoice, newest first. Status only: no phone numbers, no provider errors. */
export async function GET(request:Request){
 try{
  const ctx=await requireEditor(request);
  const q=new URL(request.url).searchParams,branch=q.get('branch')??'',invoice=q.get('invoice')??'';
  if(!branch||!invoice||invoice.length>250)return reply({error:'invalid'},400);
  const {state}=await access(request,branch,ctx);
  if(!invoiceView(state,branch,invoice))return reply({error:'notFound'},404);
  const sends=await withScope(ctx.owner,async c=>(await c.query("SELECT status,updated_at FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND branch=$2 AND rule_id=$3 ORDER BY updated_at DESC LIMIT 5",[ctx.owner,branch,'invoice:'+invoice])).rows as {status:string;updated_at:string}[]);
  return reply({sends});
 }catch(e){return fail(e);}
}

/** Queue the invoice for the member over the club's own WhatsApp connection. Resend queues another message. */
export async function POST(request:Request){
 if(!sameOrigin(request))return reply({error:'origin'},403);
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 try{
  const ctx=await requireEditor(request);
  const raw=await request.text();if(raw.length>2000)return reply({error:'limit'},413);
  const body=bodySchema.parse(JSON.parse(raw));
  const {state}=await access(request,body.branch,ctx);
  const view=invoiceView(state,body.branch,body.invoice);
  if(!view)return reply({error:'notFound'},404);
  if(view.invoice.voided)return reply({error:'voided'},409);
  const member=view.member;
  if(member.archived||member.demo)return reply({error:'memberNotEligible'},409);
  if(member.whatsapp?.enabled!==true)return reply({error:'consent'},409);
  if(!(await clubAllows(ctx.owner,'whatsappAutomation')))return reply({error:'plan'},403);
  const raw1=member.phone.trim().replace(/[\s()-]/g,'');
  const to=whatsappPhone(member.phone)??(/^01[0125][0-9]{8}$/.test(raw1)?'20'+raw1.slice(1):null);
  if(!to)return reply({error:'noPhone'},409);
  const digest=whatsappPhoneDigest(to);
  if(digest&&await whatsappOptedOut(ctx.owner,digest))return reply({error:'optedOut'},409);
  const connection=await withScope(ctx.owner,async c=>{
   const l=(await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1',[ctx.owner])).rows[0];
   if(l&&!licenseState(normalizeLicense(l)).writable)return 'license' as const;
   return ((await c.query(`SELECT session_id FROM gymos.whatsapp_provider_connections WHERE owner_id=$1 AND provider='wppconnect' AND status='CONNECTED' AND branch=$2 ORDER BY session_id LIMIT 1`,[ctx.owner,body.branch])).rows[0] as {session_id:string}|undefined)??null;
  });
  if(connection==='license')return reply({error:'license'},403);
  if(!connection)return reply({error:'noConnection'},409);
  const ar=body.lang?body.lang==='ar':member.waLang?member.waLang==='ar':true;
  const link=siteOrigin()+'/inv/'+signInvoiceLink(ctx.owner,body.branch,body.invoice);
  const text=invoiceMessage(view,link,ar);
  const result=await withScope(ctx.owner,async c=>{
   const recent=(await c.query("SELECT 1 FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND rule_id=$2 AND updated_at>now()-interval '60 seconds' AND status<>'cancelled' LIMIT 1",[ctx.owner,'invoice:'+body.invoice])).rowCount;
   if(recent)return 'tooSoon' as const;
   const n=Number((await c.query("SELECT count(*) AS n FROM gymos.whatsapp_outbox WHERE owner_id=$1 AND rule_id=$2",[ctx.owner,'invoice:'+body.invoice])).rows[0].n)+1;
   const id=createHash('sha256').update(JSON.stringify(['invoice-send',ctx.owner,body.branch,body.invoice,n])).digest('hex');
   await c.query(`INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,provider,session_id,message_type,payload) VALUES($1,$2,$3,$4,$5,$6,'pending','wppconnect',$7,'rule',$8)`,[ctx.owner,id,body.branch,member.id,'invoice:'+body.invoice,'n'+n,connection.session_id,JSON.stringify({to,text,kind:'invoice',invoice:body.invoice})]);
   return n;
  });
  if(result==='tooSoon')return reply({error:'tooSoon'},429);
  wakeWppWorker('invoiceSend');
  return reply({ok:true,status:'queued',n:result});
 }catch(e){return fail(e);}
}
