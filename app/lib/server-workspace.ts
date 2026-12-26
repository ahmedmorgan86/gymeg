import {exactPrivateCredit} from './member-private-credit';
import {readDeadlineScope} from './read-transaction';
import {readOwnerVersion} from './member-summary-store';
import {commercialEnabled,commercialContext} from './commercial';
import {closedCode,CommercialError,type License} from './licensing';
import {readEntitySpace,readEntitySpaceForWrite,readEntityCoreOrSpace} from './entity-store';
import {writeEntityLayout,assembleState} from './entity-state.ts';
import {db,withScope} from './database';
import {readMemberPortalSlice} from './member-portal-slice';
import {isFirestorePersistence,firestoreReadSpace,firestoreCachedSpace} from './firestore-db.ts';
import {cookies} from 'next/headers';
import {getChatGPTUser} from '../chatgpt-auth';
import {emptyState,type GymState} from './domain';
import {normalize} from './extensions';
import {fullAdministration,legacyBranchScope,type Role} from './access';
import {staffMembership} from './firestore-team';
import {sliceBackend} from './workspace-reads';
import {packetQueries,type PacketOmit} from './workspace-packet';
import {readSlice,readMemberSlice,type Collection,type SliceQuery,type SliceBackend} from './workspace-slice';
import {readPacketSnapshot} from './packet-snapshot';
import {maintenanceState,maintenanceBlocks} from './maintenance-mode.ts';
async function resolveContext(allowClosedTrial=false){const user=await getChatGPTUser();if(!user)return null;const gym=(await cookies()).get('gymos-space')?.value;if(commercialEnabled()){const club=await commercialContext(user,gym,(await cookies()).get('gymos-support')?.value);// Every authenticated route comes through here, so an expired or suspended subscription ends the
 // session on the next request - including one from a tab that was already open. A closed trial and
 // a closed paid subscription keep distinct codes because the screen says different things.
 const closed=allowClosedTrial?null:closedCode(club.license);
 if(!club.support&&!club.platformOwnerAccess&&closed)throw new CommercialError(closed,403);return{user,owner:club.storage_key,tenantId:club.id,name:club.name,license:club.license,role:club.role,branches:club.branches,support:club.support,platformOwnerAccess:club.platformOwnerAccess};}if(!gym||gym===user.userId)return{user,owner:user.userId,tenantId:user.userId,license:null as License|null,role:'owner' as Role,branches:null as string[]|null,support:undefined};const membership=isFirestorePersistence()?await staffMembership(gym,user.userId):await db.prepare('SELECT role,branches FROM gym_access WHERE owner_id=? AND user_id=? AND revoked=0').bind(gym,user.userId).first<{role:Role;branches:string}>(gym);if(!membership)throw new Error('forbidden');return{user,owner:gym,tenantId:gym,license:null as License|null,role:membership.role as Role,branches:legacyBranchScope(membership.branches,membership.role as Role),support:undefined};}
/**
 * The maintenance switch, in the one place every authenticated route and page resolves its role.
 *
 * Owner only: the owner keeps the console so they can turn it off. Everyone else - a member, a
 * receptionist, a coach, a support session - is refused before any data is read, so a half-migrated
 * system is never rendered to a person who cannot tell it is half-migrated.
 */
export async function guardMaintenance(role:string){
 const state=await maintenanceState();
 if(!maintenanceBlocks(state,role))return;
 throw new CommercialError('maintenance',503);
}
export async function context(allowClosedTrial=false){
 const ctx=await resolveContext(allowClosedTrial);
 if(ctx)await guardMaintenance(ctx.role);
 return ctx;
}

export async function administrator(ctx:NonNullable<Awaited<ReturnType<typeof context>>>){const space=await readSpaceMeta(ctx.owner);return fullAdministration(ctx.role,ctx.branches,space.state.branches.map(b=>b.id));}
/** Revision only (one row/document). Falls back to the full read for a club without entity storage. */
export async function readRevision(owner:string){const r=await sliceBackend().revision(owner);if(r!==null)return r;return (await readSpace(owner)).revision;}
/** Settings, branches, and revision with no entity collections (every collection is empty). */
export async function readSpaceMeta(owner:string){return (await readSpaceSlice(owner,null)) as {state:GymState;revision:number};}
/** Only the requested collections; falls back to the full read on legacy layout, so callers must not rely on other collections being empty. */
export async function readSpaceSlice(owner:string,query:SliceQuery|null){const sliced=await readSlice(sliceBackend(),owner,query,normalize);if(sliced)return{state:sliced.state,revision:sliced.revision};return readSpace(owner);}
/** What the member portal view needs for one member (see readMemberSlice); full read on legacy layout. */
async function hydrateMemberSpace(owner:string,memberId:string,branch:string,portalNow?:string):Promise<{state:GymState;revision:number;occupancy?:number}>{if(portalNow&&process.env.GYMOS_MEMBER_PORTAL_READS==='1'&&!isFirestorePersistence()){try{const portal=await readMemberPortalSlice(sliceBackend(),withScope,{owner,member:memberId,branch,now:portalNow});if(portal)return portal;}catch{/* Exact existing hydration remains the fallback. */}}const sliced=await readMemberSlice(sliceBackend(),owner,memberId,branch,normalize,{stripLogo:true});if(sliced)return{state:sliced.state,revision:sliced.revision};return readSpace(owner);}
/** Private money override never enters GymState or invoice output. Refuse stale/capped data. */
export async function readMemberSpace(owner:string,memberId:string,branch:string,portalNow?:string):Promise<{state:GymState;revision:number;occupancy?:number;credit?:number}>{
 if(process.env.GYMOS_PRIVATE_MEMBER_CREDIT!=='1'||!new Set((process.env.GYMOS_PRIVATE_MEMBER_CREDIT_OWNERS??'').split(',').filter(Boolean)).has(owner))return hydrateMemberSpace(owner,memberId,branch,portalNow);
 if(isFirestorePersistence())throw Error('credit-backend-unsupported');
 const deadline=Date.now()+4000,scope=readDeadlineScope(deadline),before=await scope(owner,async c=>{const row=(await c.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1',[owner])).rows[0] as {payload:string}|undefined;if(!row||JSON.parse(row.payload)._entityStorage!==1)throw Error('credit-legacy-layout');return readOwnerVersion(c,owner);});if(before===null)throw Error('credit-version');
 const hydrated=await hydrateMemberSpace(owner,memberId,branch,portalNow);
 const credit=await scope(owner,async c=>{if(await readOwnerVersion(c,owner)!==before)throw Error('credit-changed');const row=(await c.query('SELECT revision,payload FROM gymos.gym_states WHERE user_id=$1',[owner])).rows[0] as {revision:number;payload:string}|undefined;if(!row||row.revision!==hydrated.revision)throw Error('credit-revision');if(JSON.parse(row.payload)._entityStorage!==1)throw Error('credit-legacy-layout');const result=await exactPrivateCredit(c,owner,hydrated.state.payments,memberId,branch);if(result.status!=='ok'||await readOwnerVersion(c,owner)!==before)throw Error('credit-unavailable');return result.credit;});
 return{...hydrated,credit};
}
/**
 * What GET /api/workspace needs: only the collections packet() will ship to this
 * caller (their branches, their role), never events/receipts, and photo versions
 * instead of photo bytes. Same packet as the full read; falls back to it for
 * legacy layouts. Returns the photo versions to pass to packet().
 */
export async function readSpaceForPacket(owner:string,ctx:Pick<Context,'role'|'branches'|'user'>,omit:PacketOmit=[],deps?:{backend?:SliceBackend;full?:()=>Promise<{state:GymState;revision:number}>}){
  const be=deps?.backend??sliceBackend();
  const full=deps?.full??(()=>readSpace(owner));
  if(!deps?.backend&&isFirestorePersistence()){const revision=await readRevision(owner);const hit=firestoreCachedSpace(owner,revision);if(hit)return{current:{state:hit,revision},photoVersions:undefined};}
  const queries=(metadata:Record<string,unknown>)=>packetQueries(ctx,(metadata.settings??{}) as GymState['settings'],omit);
  // The packet used to be assembled from separate statements, and the only check was that the revision
  // had not moved between them. That proves no write landed mid-read; it does not prove the rows came
  // from one instant, and a revision read that is itself behind passes it. Measured on the live build:
  // GET /api/workspace answered revision=453 holding 13 payments while the club was at 465 with 16.
  // The backend now hands back one REPEATABLE READ snapshot with the token it was taken at, and the
  // token is read again after the snapshot closes: a write in that window rebuilds the packet, and a
  // second one falls back to the full read rather than shipping a packet built on an older instant.
  if(be.packetSnapshot&&be.freshToken)return readPacketSnapshot(be,owner,queries,full,(m,rows)=>normalize(assembleState(m,rows,{})));
  const sliced=await readSlice(be,owner,queries,normalize,{stripLogo:true});
  if(!sliced)return{current:await full(),photoVersions:undefined}; // disabled or legacy: no photo scan
  const photoVersions=await be.photoVersions(owner);
  if(await be.revision(owner)!==sliced.revision)return{current:await full(),photoVersions:undefined}; // a commit landed between rows and photo versions
  return{current:{state:sliced.state,revision:sliced.revision},photoVersions};
}
export type {Collection,SliceQuery};
export type Context=NonNullable<Awaited<ReturnType<typeof context>>>;
/** Photo-free parity of readSpace for READ-ONLY consumers: identical bootstrap/normalize/revision
 semantics, but the PG entity branch reads via readEntityCore so photo bodies are never hydrated.
 Mutation flows must keep readSpace: persistSpace derives intentional photo deletions by diffing the
 caller-supplied states, so a photo-free current would orphan rows a caller meant to delete. */
/**
 * A brand-new club used to be seeded as one legacy payload, and every bounded route fails closed on
 * that layout (`isEntityLayout`), so the first screen a new club opened answered 501 on today-visits,
 * last-visits, open-visits, member-candidates, visit-trend and quota-issues (23 December 2026, first
 * thing a paying customer sees). `splitState` only ran on the first write, and a new club has none.
 *
 * The seed now writes the entity layout in the same transaction it inserts the row: metadata with
 * `_entityStorage`, the entity rows, and the photos. Idempotent - a club already in the entity layout
 * is left alone, so this can run on every seed without a second migration.
 */
async function seedEntityLayout(owner:string,state:GymState){
 await withScope(owner,async client=>{
  const row=(await client.query('SELECT payload FROM gymos.gym_states WHERE user_id=$1 FOR UPDATE',[owner])).rows[0] as {payload:string}|undefined;
  if(!row)return;
  if(JSON.parse(row.payload)._entityStorage===1)return;
  await writeEntityLayout(client,owner,state);
 });
}

export async function readSpaceCore(owner:string){ 
if(isFirestorePersistence())return readSpace(owner);const row=await db.prepare('SELECT payload,revision FROM gym_states WHERE user_id=?').bind(owner).first<{payload:string;revision:number}>(owner);if(!row)return readSpace(owner);if(JSON.parse(row.payload)._entityStorage===1){const core=await readEntityCoreOrSpace(owner);return{state:normalize(core.state),revision:core.revision};}return{state:normalize(JSON.parse(row.payload) as GymState),revision:row.revision};}
export async function readSpace(owner:string){if(isFirestorePersistence()){return firestoreReadSpace(owner);}let row=await db.prepare('SELECT payload,revision FROM gym_states WHERE user_id=?').bind(owner).first<{payload:string;revision:number}>(owner);if(!row){const {seedNewClubDefaults}=await import('./club-defaults');const state=seedNewClubDefaults(emptyState());await db.prepare('INSERT OR IGNORE INTO gym_states(user_id,payload,revision,updated_at) VALUES(?,?,0,?)').bind(owner,JSON.stringify(state),new Date().toISOString()).run(owner);await seedEntityLayout(owner,state);row=await db.prepare('SELECT payload,revision FROM gym_states WHERE user_id=?').bind(owner).first<{payload:string;revision:number}>(owner);}if(!row)throw Error('unavailable');if(JSON.parse(row.payload)._entityStorage===1){const stored=await readEntitySpace(owner);return{state:normalize(stored.state),revision:stored.revision};}return{state:normalize(JSON.parse(row.payload) as GymState),revision:row.revision};}
/** Same as readSpace for mutation flows whose response does not echo state photos: photo bodies are never fetched (placeholders mark them as unchanged), which removes the per-write egress of the club's whole photo set. */
export async function readSpaceForWrite(owner:string){if(isFirestorePersistence()){return firestoreReadSpace(owner);}let row=await db.prepare('SELECT payload,revision FROM gym_states WHERE user_id=?').bind(owner).first<{payload:string;revision:number}>(owner);if(!row){const {seedNewClubDefaults}=await import('./club-defaults');const state=seedNewClubDefaults(emptyState());await db.prepare('INSERT OR IGNORE INTO gym_states(user_id,payload,revision,updated_at) VALUES(?,?,0,?)').bind(owner,JSON.stringify(state),new Date().toISOString()).run(owner);await seedEntityLayout(owner,state);row=await db.prepare('SELECT payload,revision FROM gym_states WHERE user_id=?').bind(owner).first<{payload:string;revision:number}>(owner);}if(!row)throw Error('unavailable');if(JSON.parse(row.payload)._entityStorage===1){const stored=await readEntitySpaceForWrite(owner);return{state:normalize(stored.state),revision:stored.revision};}return{state:normalize(JSON.parse(row.payload) as GymState),revision:row.revision};}
export {packet} from './workspace-packet';
// The maintenance refusal travels through the same CommercialError the subscription checks use, and
// about forty routes turn that into `reply({error:code}, status)`. Adding the header here instead of
// in each of them keeps the rule in one place: a maintenance answer is always a 503 with a
// Retry-After, whichever route produced it.
export const reply=(data:unknown,status=200)=>{const headers:Record<string,string>={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'};if(status===503&&(data as {error?:unknown}|null)?.error==='maintenance')headers['Retry-After']='120';return Response.json(data,{status,headers});};
export {sameOrigin,requestClientIp} from './request-origin';
export async function hash(text:string){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).map(b=>b.toString(16).padStart(2,'0')).join('');}
