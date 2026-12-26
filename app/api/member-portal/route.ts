import {codeMemberIdentity} from '../../lib/member-code-session';
import {memberSessionToken} from '../../lib/member-code';
import {createHash} from 'node:crypto';
import {getChatGPTUser} from '../../chatgpt-auth';
import {getPool,withScope} from '../../lib/database';
import {reply,readSpaceSlice,readMemberSpace,sameOrigin,context} from '../../lib/server-workspace';
import {maintenanceState} from '../../lib/maintenance-mode.ts';
import {withEgress,egressHeader} from '../../lib/db-egress';
import {portalStatus} from '../../lib/member-status';
import {readMemberStatus} from '../../lib/member-status-read';
import {readClubRevision} from '../../lib/club-revision';
import {countEgress} from '../../lib/egress-counter';
import {clientFacts} from '../../lib/egress-labels';
import {licenseState,CommercialError,type License} from '../../lib/licensing';
import {normalizeLicense} from '../../lib/commercial';
import {memberView} from '../../lib/member-view';
import {assertRequestTenant} from '../../lib/request-tenant';
import {isFirestorePersistence,getFirestoreDb} from '../../lib/firestore-db';
import {firebaseMemberLicense} from '../../lib/firebase-member-auth';
async function handle(request:Request){try{if((await maintenanceState()).on)return reply({error:'maintenance'},503);const url=new URL(request.url);const member=url.searchParams.get('member');const codeToken=!member?memberSessionToken(request):null;const codeIdentity=codeToken?await codeMemberIdentity(request):null;/* A stale member cookie must fall through to the owner session below, not 401 here. */const user=codeIdentity?null:await getChatGPTUser();if(!codeIdentity&&!user)return reply({error:'auth'},401);
if(member){const ctx=await context();if(!ctx)return reply({error:'auth'},401);if(!['owner','manager'].includes(ctx.role))return reply({error:'forbidden'},403);assertRequestTenant(request,ctx.tenantId,Boolean(ctx.license));if(url.searchParams.get('club')!==ctx.tenantId)return reply({error:'forbidden'},403);
if(!ctx.support&&ctx.license&&!licenseState(ctx.license).writable)return reply({error:'licenseReadOnly'},403);
const {state:found}=await readSpaceSlice(ctx.owner,{collections:['members'],ids:[member]});const m=found.members.find(m=>m.id===member&&!m.archived&&!m.demo);
if(!m||ctx.branches&&!ctx.branches.includes(m.branch))return reply({error:'forbidden'},403);
const portalNow=new Date().toISOString(),{state,occupancy,credit}=await readMemberSpace(ctx.owner,m.id,m.branch,portalNow);
return reply(portalShape({...memberView(state,m.id,m.branch,portalNow,occupancy,credit),clubs:[{id:ctx.owner}],selected:ctx.owner,staffPreview:true},request));}
if(codeIdentity){if(codeIdentity.pin_must_change)return reply({error:'pinChangeRequired'},403);
const portalNow=new Date().toISOString(),chosen=url.searchParams.get('club');if(chosen&&chosen!==codeIdentity.owner_id)return reply({error:'notLinked'},404);
// The minute poll answers from the narrow read; anything it is not sure of falls through to the full view.
if(url.searchParams.get('revision')==='1'){const out=await withEgress(async()=>readClubRevision(codeIdentity.owner_id));countEgress(codeIdentity.owner_id,'member-revision',out.bytes);return reply({revision:out.result});}
if(url.searchParams.get('status')==='1'){const lightRead=await withEgress(()=>readMemberStatus(codeIdentity.owner_id,codeIdentity.member_id,codeIdentity.branch,portalNow));countEgress(codeIdentity.owner_id,'member-portal:status',lightRead.bytes,clientFacts(request));const light=lightRead.result;if(light){return reply({...light,subscriptionReadOnly:!await licenseWritable(codeIdentity.owner_id),clubs:[{id:codeIdentity.owner_id}],selected:codeIdentity.owner_id});}}
const full=await withEgress(()=>readMemberSpace(codeIdentity.owner_id,codeIdentity.member_id,codeIdentity.branch,portalNow));countEgress(codeIdentity.owner_id,'member-portal:full',full.bytes,clientFacts(request));const {state,occupancy,credit}=full.result;if(!state.members.some(m=>m.id===codeIdentity.member_id&&m.branch===codeIdentity.branch&&!m.demo&&!m.archived))return reply({error:'notLinked'},404);
return reply(portalShape({...memberView(state,codeIdentity.member_id,codeIdentity.branch,portalNow,occupancy,credit),subscriptionReadOnly:!await licenseWritable(codeIdentity.owner_id),clubs:[{id:codeIdentity.owner_id}],selected:codeIdentity.owner_id},request));}if(!user)return reply({error:'auth'},401);if(isFirestorePersistence()){const snapshot=await getFirestoreDb().collection('member_portal_access').where('user_id','==',user.userId).get();const links=snapshot.docs.map(doc=>doc.data() as {owner_id:string;member_id:string;branch:string;revoked:boolean}).filter(link=>link.revoked===false);return await linkedPortalResponse(links,request);}const client=await getPool().connect();let links;try{await client.query('BEGIN');await client.query("SELECT set_config('app.actor',$1,true)",[user.userId]);links=(await client.query('SELECT owner_id,member_id,branch FROM gymos.member_portal_access WHERE user_id=$1 AND NOT revoked',[user.userId])).rows;await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}return await linkedPortalResponse(links,request);}catch(e){if(e instanceof CommercialError)return reply({error:e.code},e.status);return reply({error:'unavailable'},503);}}
export async function POST(request:Request){try{if(!sameOrigin(request))return reply({error:'origin'},403);const user=await getChatGPTUser();if(!user)return reply({error:'auth'},401);const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>8192)return reply({error:'limit'},413);let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return reply({error:'invalid'},400);}if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return reply({error:'invalid'},400);const body=parsed as Record<string,unknown>;if(typeof body.invite!=='string'||!/^[a-f0-9]{64}$/.test(body.invite))return reply({error:'invalid'},400);const hash=createHash('sha256').update(body.invite).digest('hex');if(isFirestorePersistence()){const matches=await getFirestoreDb().collection('member_portal_access').where('invite_hash','==',hash).limit(2).get();if(matches.size!==1)return reply({error:'invalidInvite'},403);const ref=matches.docs[0].ref;const claimed=await getFirestoreDb().runTransaction(async tx=>{const doc=await tx.get(ref),found=doc.data();if(!found||found.invite_hash!==hash||found.user_id||found.revoked||Date.parse(found.expires_at)<=Date.now()||found.email!==user.email.toLowerCase())return false;tx.update(ref,{user_id:user.userId,invite_hash:null});return true;});return claimed?reply({ok:true}):reply({error:'invalidInvite'},403);}const client=await getPool().connect();try{await client.query('BEGIN');await client.query("SELECT set_config('app.actor',$1,true),set_config('app.member_invite',$2,true)",[user.userId,hash]);const found=(await client.query('SELECT owner_id,member_id,email FROM gymos.member_portal_access WHERE invite_hash=$1 AND user_id IS NULL AND NOT revoked AND expires_at>now() FOR UPDATE',[hash])).rows[0];if(!found||found.email!==user.email.toLowerCase()){await client.query('ROLLBACK');return reply({error:'invalidInvite'},403);}const claimed=(await client.query('UPDATE gymos.member_portal_access SET user_id=$1,invite_hash=NULL WHERE owner_id=$2 AND member_id=$3 RETURNING member_id',[user.userId,found.owner_id,found.member_id])).rowCount;if(claimed!==1){await client.query('ROLLBACK');return reply({error:'invalidInvite'},403);}await client.query('COMMIT');return reply({ok:true});}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}catch{return reply({error:'unavailable'},503);}}

async function linkedPortalResponse(links:{owner_id:string;member_id:string;branch:string}[],request:Request){const owner=new URL(request.url).searchParams.get('club');const link=owner?links.find(l=>l.owner_id===owner):links[0];/* A visitor with no member link is not signed in as a member, so this answers 401 like the
  no-session branch above instead of 404. The member app asks for the portal before anyone has
  signed in, and a 404 there read as a broken route in the console (24 Dec review). */
if(!link)return reply({error:'auth'},401);
const portalNow=new Date().toISOString();
if(new URL(request.url).searchParams.get('status')==='1'){const light=await readMemberStatus(link.owner_id,link.member_id,link.branch,portalNow);if(light){return reply({...light,subscriptionReadOnly:!await licenseWritable(link.owner_id),clubs:links.map(l=>({id:l.owner_id})),selected:link.owner_id});}}
const full=await withEgress(()=>readMemberSpace(link.owner_id,link.member_id,link.branch,portalNow));countEgress(link.owner_id,'member-portal:full',full.bytes,clientFacts(request));const {state,occupancy,credit}=full.result;if(!state.members.some(m=>m.id===link.member_id&&m.branch===link.branch&&!m.archived&&!m.demo))return reply({error:'notLinked'},404);
return reply(portalShape({...memberView(state,link.member_id,link.branch,portalNow,occupancy,credit),subscriptionReadOnly:!await licenseWritable(link.owner_id),clubs:links.map(l=>({id:l.owner_id})),selected:link.owner_id},request));}

/**
 * The member app polls every minute, and the full portal answer is the whole member view
 * (82 KB compressed, measured on the served build). With ?status=1 the same authenticated
 * read returns only what changes minute to minute - presence, unread staff messages, the
 * membership issue and credit - which is about a kilobyte. The app still fetches the full
 * view on open, on a tab change, on pull-to-refresh and after every action.
 */
type PortalMessage={side:string;at:string};
type PortalClass={title:string;at:string;cancelled?:boolean};
type PortalBody={seenAt?:string;messages?:PortalMessage[];classes?:PortalClass[];occupancyAsOf?:string;occupancy?:number;autoExitMinutes?:number;
 membership?:{issue?:unknown;credit?:unknown;outstanding?:unknown;plan?:unknown};clubs?:unknown;selected?:unknown;staffPreview?:unknown;subscriptionReadOnly?:boolean};
function portalShape(body:PortalBody,request:Request){
 const url=new URL(request.url);
 if(url.searchParams.get('status')!=='1')return body;
 // One builder for both paths: the narrow read and the full view cannot disagree.
 return {...portalStatus(body),subscriptionReadOnly:body.subscriptionReadOnly,clubs:body.clubs,selected:body.selected};
}
/** The club's licence state for the member app: a locked club's members keep reading
 * their membership and schedule (Ahmed's decision - locking the member hurts the
 * club's reputation and its return), flagged subscriptionReadOnly so the app hides
 * write actions; the write routes themselves still refuse on a locked licence. */
async function licenseWritable(owner:string){
 const license=isFirestorePersistence()?await firebaseMemberLicense(owner):await withScope(owner,async c=>(await c.query('SELECT l.* FROM gymos.tenant_licenses l JOIN gymos.tenants t ON t.id=l.tenant_id WHERE t.storage_key=$1',[owner])).rows[0] as License|undefined);
 return !license||licenseState(normalizeLicense(license as License)).writable;
}

/**
 * `?dbmetrics=1` answers exactly the same thing inside the egress meter and reports what
 * the read pulled out of Postgres: `x-db-bytes` for the whole request, `x-db-queries` for
 * the biggest single reads. Supabase bills data leaving Postgres for this server, so these
 * are the bytes that matter - not the JSON the phone receives, which is Vercel egress.
 */
export async function GET(request:Request){
 if(new URL(request.url).searchParams.get('dbmetrics')!=='1')return handle(request);
 const {result,bytes,queries}=await withEgress(()=>handle(request));
 const headers=new Headers(result.headers);
 headers.set('x-db-bytes',String(bytes));
 headers.set('x-db-queries',egressHeader(queries));
 return new Response(result.body,{status:result.status,statusText:result.statusText,headers});
}
