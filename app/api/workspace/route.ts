import {fullName,memberPhone} from '../../lib/member-console';
import {withEgress,egressHeader,egressKeysHeader,egressCollectionsHeader} from '../../lib/db-egress';
import {countEgress} from '../../lib/egress-counter';
import {clientFacts} from '../../lib/egress-labels';
import {assertRequestTenant} from '../../lib/request-tenant';
import {CommercialError,licenseState} from '../../lib/licensing';
import {persistSpace} from '../../lib/entity-store';
import {photoWebpEnabled} from '../../lib/photo-data-url';
import {webpOperationOk,DecodeBusy,operationHasWebp,requestClock} from '../../lib/photo-admission';
import {envelopeStateBytes,PhotoQuotaExceeded} from '../../lib/photo-budget';
import {isFirestorePersistence} from '../../lib/firestore-db';
import {STATE_BYTE_LIMIT} from '../../lib/workspace-slice';
import {tryHotOperation} from '../../lib/hot-route';
import {sliceBackend} from '../../lib/workspace-reads';
import {applyOperation,RuleError,type Operation,type GymState} from '../../lib/domain';
import {pruneOrphanRecords} from '../../lib/prune-orphans';
import {encryptGatewaySecret} from '../../lib/payment-gateway';
import {receptionPermitted} from '../../lib/access';
import {coachLink,coachScope} from '../../lib/coach-scope';
import {managersCoveringAll,grantedBranchList} from '../../lib/branch-grant';
import {clubAllows} from '../../lib/plan-features';
import {countFor,limitErrorCode,limitVerdict,limitedOperation} from '../../lib/plan-limits';
import {administrator,context,readSpace,readSpaceForWrite,readRevision,readSpaceForPacket,packet,reply,sameOrigin,hash} from '../../lib/server-workspace';
import {packetOmit} from '../../lib/workspace-packet';
import {workspaceUniqueError} from '../../lib/workspace-error';
import {after} from 'next/server';
import {sendCommunityPush} from '../../lib/web-push';
import {notifyOwnerTelegram} from '../../lib/owner-telegram';
export const dynamic='force-dynamic';
export const maxDuration=300;
// Invoices and receipts leave by email after the response, so a slow relay never delays a save.
function scheduleSystemEmail(owner:string,beforeState:GymState,afterState:GymState){
 try{after(async()=>{try{const {systemEmailForWorkspaceWrite}=await import('../../lib/system-email');await systemEmailForWorkspaceWrite({owner,before:beforeState,after:afterState});}catch{}});}catch{}
}
async function handle(request:Request){try{const ctx=await context();if(!ctx)return reply({error:'auth'},401);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));// A client that already holds this revision needs no packet: the revision is
 // one row/document, so an unchanged poll never reads the club's collections.
 const sinceParam=new URL(request.url).searchParams.get('since');if(sinceParam!==null){const since=parseInt(sinceParam,10);if(Number.isSafeInteger(since)){const probe=await withEgress(()=>readRevision(ctx.owner));countEgress(ctx.owner,'workspace:since',probe.bytes,clientFacts(request));if(since===probe.result)return reply({unchanged:true,revision:probe.result,owner:ctx.tenantId,serverNow:Date.now()});}}
 const measured=await withEgress(async()=>{const omit=packetOmit(request);const {current,photoVersions}=await readSpaceForPacket(ctx.owner,ctx,omit);return reply(packet(current,ctx,photoVersions,omit));});countEgress(ctx.owner,'workspace:full',measured.bytes,clientFacts(request));return measured.result;}catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);return reply({error:e instanceof Error&&e.message==='forbidden'?'forbidden':'unavailable'},e instanceof Error&&e.message==='forbidden'?403:503);}}
export async function POST(request:Request){try{
 if(!sameOrigin(request))return reply({error:'origin'},403);if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return reply({error:'invalid'},415);
 const ctx=await context();if(!ctx)return reply({error:'auth'},401);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));if(ctx.support)return reply({error:'supportReadOnly'},403);if(ctx.license&&!licenseState(ctx.license).writable)return reply({error:'licenseReadOnly'},403);const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>1_600_000)return reply({error:'limit'},413);
 const body=JSON.parse(raw) as{revision:number;requestId:string;operation:Operation};if(!body||!Number.isSafeInteger(body.revision)||typeof body.requestId!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(body.requestId)||!body.operation||typeof body.operation.type!=='string')return reply({error:'invalid'},400);
 const deltaMode=request.headers.get('x-gymos-sync-mode')==='delta'||new URL(request.url).searchParams.get('delta')==='1';
 if(!ctx.support){const hotDigest=await hash(JSON.stringify(body.operation));const hot=await tryHotOperation(sliceBackend(),{owner:ctx.owner,userId:ctx.user.userId,displayName:ctx.user.displayName,role:ctx.role,branches:ctx.branches,requestId:body.requestId,digest:hotDigest,revision:body.revision,operation:body.operation,deltaMode});if(hot){scheduleSystemEmail(ctx.owner,hot.before,hot.after);return reply({ok:true,revision:hot.revision});}}
 const current=deltaMode?await readSpaceForWrite(ctx.owner):await readSpace(ctx.owner); // delta replies never echo photos, so their bodies are not fetched
const coachId=ctx.role==='coach'?coachLink(current.state,ctx.user.userId):undefined;
if(ctx.role==='coach'&&!coachId)return reply({error:'forbidden'},403);
// Per-staff permissions are Pro's difference (Ahmed, 25 December 2026): on a plan without them the role
 // default applies and any stored grant is ignored, so a club that drops to Standard does not keep a
 // customisation it no longer pays for. Read once per request, and only when the club has a grant row.
 const grantsRow=current.state.settings.receptionGrants?.[ctx.user.userId];
 const grants=grantsRow&&await clubAllows(ctx.owner,'customPermissions')?grantsRow:undefined;
 if(!receptionPermitted(ctx.role,body.operation.type,grants)||(ctx.branches&&!ctx.branches.includes(body.operation.branch)))return reply({error:'forbidden'},403);
if(ctx.role==='coach'){const scope=coachScope(current.state,coachId!),coachOp=body.operation as unknown as Record<string,unknown>;if(coachOp.type==='training.assign'){if(!scope.memberIds.has(String(coachOp.member)))return reply({error:'forbidden'},403);coachOp.coach=coachId;}else if(coachOp.type==='training.complete'||coachOp.type==='training.stop'){if(!scope.assignmentIds.has(String(coachOp.id)))return reply({error:'forbidden'},403);}}
 if(['legacy.import','settings.save','logo.set','branch.add','demo.seed','demo.clear','coach.account','membership.renumber'].includes(body.operation.type)&&!(await administrator(ctx)))return reply({error:'forbidden'},403);
 if(body.operation.type==='pulse.evaluate'&&!(await clubAllows(ctx.owner,'pulse')))return reply({error:'featureUnavailable'},403);
 const webpClock=photoWebpEnabled()&&body.operation&&operationHasWebp(body.operation as never)?requestClock(request.signal):null; // one clock from admission to persist, WebP-bearing writes only
 {let ok:boolean;try{ok=await webpOperationOk(body.operation,undefined,request.signal);}catch(e){if(e instanceof DecodeBusy)return reply({error:'busy'},503);throw e;}if(!ok)return reply({error:'invalid'},400);}
 if(['member.save','member.daypass'].includes(body.operation.type)){body.operation.name=fullName(body.operation.name);body.operation.phone=memberPhone(body.operation.phone);}
 const digest=await hash(JSON.stringify(body.operation)),receipt=current.state.receipts.find(r=>r.id===ctx.user.userId+':'+body.requestId);
 if(receipt){if(receipt.digest!==digest)return reply({error:'replay'},409);return reply(deltaMode?{ok:true,revision:current.revision,replay:true}:packet(current,ctx,undefined,packetOmit(request)));}if(body.revision!==current.revision)return reply({error:'conflict'},409);
 
 if(body.operation.type==='payment.gateway.save'){const op=body.operation as Record<string,unknown>;if(typeof op.paymobSecretKey==='string'&&op.paymobSecretKey.trim())op.paymobSecretKeyEnc=encryptGatewaySecret(op.paymobSecretKey.trim());if(typeof op.paymobHmacSecret==='string'&&op.paymobHmacSecret.trim())op.paymobHmacSecretEnc=encryptGatewaySecret(op.paymobHmacSecret.trim());delete op.paymobSecretKey;delete op.paymobHmacSecret;}
 // A plan's limits are enforced here, on the server, not in the form that drew them: a club at
 // its member or branch count cannot add one more, and a club already past a limit keeps working.
 if(ctx.license){const kind=limitedOperation(body.operation.type,!body.operation.id);if(kind){const verdict=limitVerdict(countFor(current.state,kind),Number(ctx.license.limits?.[kind]??0));if(verdict==='refused')return reply({error:limitErrorCode(kind)},409);}}
 let state=applyOperation(current.state,body.operation,new Date().toISOString(),ctx.user.displayName,()=>crypto.randomUUID());if(body.operation.type==='member.save'&&!body.operation.id){const added=state.members.at(-1)!;state=applyOperation(state,{type:'card.issue',branch:body.operation.branch,id:added.id},new Date().toISOString(),ctx.user.displayName,()=>crypto.randomUUID());}state.receipts.push({id:ctx.user.userId+':'+body.requestId,digest});if(state.receipts.length>1000)state.receipts.shift();if(envelopeStateBytes(state,!isFirestorePersistence())>STATE_BYTE_LIMIT)return reply({error:'limit'},413);
 if(webpClock){try{webpClock();}catch(e){if(e instanceof DecodeBusy)return reply({error:'busy'},503);throw e;}} // every await since admission (hash, receipt) is behind us: abort/expiry means no write
 // Storage hygiene, once per full-state write: rows that name a member who is gone are dropped
 // here rather than allowed to fail a later write (25 December: 117 x 500 in twenty minutes).
 // The hot path never comes through here - it writes a slice, not the club.
 pruneOrphanRecords(state);
 if(!await persistSpace(ctx.owner,current,state))return reply({error:'conflict'},409);scheduleSystemEmail(ctx.owner,current.state,state);const branchGrant=body.operation.type==='branch.add'&&!isFirestorePersistence()?await grantNewBranchToFullManagers(ctx.owner,ctx.user.userId,current.state.branches.map(b=>b.id),state.branches.at(-1)):null;if(body.operation.type==='community.reply'){const target=body.operation.member,message=state.community?.messages.at(-1);if(message&&message.member===target)try{after(async()=>{try{await sendCommunityPush(ctx.owner,message.branch,'member',target,'/member',message.id);}catch{}});}catch{}}
 // One alert per unresolved item: the operation is applied once because the request receipt makes a
 // retry the same request, so this cannot fire twice for one kept scan.
 if(body.operation.type==='visit.unresolved'){const unresolved=body.operation as Record<string,unknown>;try{after(async()=>{try{await notifyOwnerTelegram('visit unresolved',{club:ctx.tenantId,branch:String(unresolved.branch??''),member:String(unresolved.member??unresolved.code??''),scan:String(unresolved.at??''),detail:String(unresolved.reason??'')});}catch{}});}catch{}}
 if(body.operation.type==='pulse.decide'&&body.operation.approved===true){const pulseId=String(body.operation.id),pulseBranch=body.operation.branch;try{after(async()=>{try{const {enqueuePulseWhatsApp}=await import('../../lib/whatsapp-server');await enqueuePulseWhatsApp(ctx.owner,pulseBranch,pulseId);}catch{}});}catch{}}
 const nextRev=current.revision+1;
 return reply(deltaMode?{ok:true,revision:nextRev,...(branchGrant?{branchGrant}:{})}:{...packet({state,revision:nextRev},ctx,undefined,packetOmit(request)),...(branchGrant?{branchGrant}:{})});
 }catch(e){console.error('[Workspace Route Mutation Error]:',e);const unique=workspaceUniqueError(e);if(unique)return reply({error:unique},409);if(e instanceof CommercialError)return reply({error:e.code},e.status);if(e instanceof Error&&e.message.startsWith('member_access_sync_failed'))return reply({error:'memberAccessSyncFailed'},409);if(e instanceof PhotoQuotaExceeded)return reply({error:'photoQuota'},413);if(e instanceof RuleError)return reply({error:e.code},400);if((e as {audit?:boolean})?.audit===true)return reply({error:'auditUnavailable'},503);if(e instanceof SyntaxError||e instanceof RangeError)return reply({error:'invalid'},400);// A programming error is not an outage: this path answered 503 {"error":"unavailable"}
 // for a TypeError, telling the club the service was down while it was serving (the
 // close-month TypeError of 05:28:22Z). Only a lost connection keeps the 503.
 const lost=typeof (e as {code?:unknown})?.code==='string'&&/^(08|57P|ECONN|ETIMEDOUT)/.test(String((e as {code?:string}).code));
 return reply({error:e instanceof Error&&e.message==='forbidden'?'forbidden':lost?'unavailable':'server'},e instanceof Error&&e.message==='forbidden'?403:lost?503:500);}}

// Adding a branch must not silently demote the managers who covered every branch:
// they receive the new branch, so full administration is preserved. Managers the
// owner already restricted keep exactly the scope the owner gave them.
async function grantNewBranchToFullManagers(owner:string,actor:string,previousBranchIds:string[],added?:{id:string;name:string}):Promise<{granted:number;error?:string}>{
 if(!added||previousBranchIds.includes(added.id))return {granted:0};
 try{
  const {withScope}=await import('../../lib/database');
  return await withScope(owner,async client=>{
   const rows=(await client.query("SELECT user_id,branches FROM gymos.gym_access WHERE owner_id=$1 AND role='manager' AND revoked=0",[owner])).rows as {user_id:string;branches:string}[];
   const staff=rows.map(row=>({user:row.user_id,role:'manager',branches:JSON.parse(row.branches||'[]') as string[]}));
   const targets=managersCoveringAll(staff,previousBranchIds);
   for(const member of targets){
    await client.query("UPDATE gymos.gym_access SET branches=$1 WHERE owner_id=$2 AND user_id=$3 AND role='manager' AND revoked=0",[JSON.stringify(grantedBranchList(member.branches,added.id)),owner,member.user]);
    await client.query("INSERT INTO gymos.gym_access_events(id,owner_id,actor,target,action,details) VALUES($1,$2,$3,$4,$5,$6::jsonb)",[crypto.randomUUID(),owner,actor,member.user,'branch.grant',JSON.stringify({branch:added.id,name:added.name,reason:'allBranchManager'})]);
   }
   return {granted:targets.length};
  });
 }catch(error){console.warn('branch_grant_failed',error);return {granted:0,error:error instanceof Error?error.message:'failed'};}
}

/**
 * `?dbmetrics=1` answers exactly the same packet inside the egress meter and reports what the
 * read pulled out of Postgres: `x-db-bytes` for the request, `x-db-queries` for the biggest
 * single reads, `x-db-keys` for the biggest keys of the gym_states payload. The manager
 * screens are measured with this before any read is split.
 */
export async function GET(request:Request){
 if(new URL(request.url).searchParams.get('dbmetrics')!=='1')return handle(request);
 const {result,bytes,queries,keys,collections}=await withEgress(()=>handle(request));
 const headers=new Headers(result.headers);
 headers.set('x-db-bytes',String(bytes));
 headers.set('x-db-queries',egressHeader(queries));
 headers.set('x-db-keys',egressKeysHeader(keys));
 headers.set('x-db-collections',egressCollectionsHeader(collections));
 return new Response(result.body,{status:result.status,statusText:result.statusText,headers});
}
