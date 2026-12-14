import {readFileSync} from 'node:fs';
import {test,after} from 'node:test';import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
// The promise a club relies on: a backup our own export produces must restore through our own
// commit. This test does not hand-build the archive; it exports a seeded club with
// buildCoreBuffer + nextPhotoPage + nextEventPage, stages exactly those bytes, and commits them
// with the same manifest app/lib/backup-client.ts builds. Synthetic data only.
import {registerHooks,stripTypeScriptTypes} from 'node:module';
globalThis.__v3RestoreTx=0;const real=globalThis.__v3Db=await bootstrapDb();delete process.env.GYMOS_COMMERCIAL;
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},load(url,c,n){
 if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:`export const getPool=()=>({connect:async()=>({query:async(s,v)=>{if(s==='BEGIN')globalThis.__v3RestoreTx++;try{return await globalThis.__v3Db.query(s,v);}finally{if(s==='COMMIT'||s==='ROLLBACK')globalThis.__v3RestoreTx--;}},release(){}})});export async function withScope(owner,work){return globalThis.__v3Db.transaction(async c=>{await c.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);return work(c);});}export const db={prepare(){throw Error("unexpected")},async batch(){throw Error("unexpected")}};`};
 if(url.endsWith('/app/lib/firestore-db.ts'))return{format:'module',shortCircuit:true,source:'export const getFirestoreDb=()=>{throw Error("unexpected")};export const isFirestorePersistence=()=>false;export const firestorePersistSpace=()=>{throw Error("unexpected")};export const firestoreReadSpace=()=>{throw Error("unexpected")};export const firestoreCachedSpace=()=>null;export const isFirebaseConfigured=()=>false;'};
 if(url.endsWith('/app/lib/realtime-broadcast.ts'))return{format:'module',shortCircuit:true,source:'export const processWorkspaceOutbox=async()=>{};'};return n(url,c);
}});
after(()=>real.close());
const {createSession,openUploadSection,putSectionChunk,commitRestoreV3,validateManifest,buildCoreBuffer,nextPhotoPage,nextEventPage,packPhotoPages,packEventPages,photoCount,archiveCount}=await import('../app/lib/backup-v3.ts');
const {BACKUP_CHUNK_BYTES}=await import('../app/lib/backup-transfer.ts');
const {readEntityCore}=await import('../app/lib/entity-store.ts');
const {splitState}=await import('../app/lib/entity-state.ts');
const {emptyState,applyOperation}=await import('../app/lib/domain.ts');
const sha=(b)=>createHash('sha256').update(b).digest('hex');
// 1x1 JPEG, the same shape a member photo has.
const JPEG='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
function clubState(n){let st=emptyState();st.settings.timezone='Africa/Cairo';for(let i=0;i<n;i++){st=applyOperation(st,{type:'member.save',branch:'main',name:'Member '+(i+1),phone:'0100000'+String(i).padStart(4,'0'),joined:'2026-10-01',expires:'2026-12-01'},'2026-11-22T10:00:00Z','T',randomUUID);}return st;}
async function seed(owner,state){
  const {metadata,entities}=splitState(state);
  for(const t of ['gym_entities','gym_states','gym_photos','gym_activity_archive'])await real.query(`DELETE FROM gymos.${t} WHERE ${t==='gym_states'?'user_id':'owner_id'}=$1`,[owner]);
  await real.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,5,$3)',[owner,JSON.stringify({...metadata,_entityStorage:1,_activityArchive:1}),new Date().toISOString()]);
  for(const e of entities)await real.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,$2,$3,$4,$5,$6)',[owner,e.collection,e.entity_id,e.position,e.branch,JSON.stringify(e.payload)]);
  return state;
}
async function stage(owner,actor,session,kind,ordinal,buf){
  const digest=sha(buf),opened=await openUploadSection(owner,actor,session,kind,ordinal,buf.length,digest);
  for(let i=0;i<opened.parts;i++)await putSectionChunk(owner,actor,opened.id,i,buf.subarray(i*BACKUP_CHUNK_BYTES,(i+1)*BACKUP_CHUNK_BYTES).toString('base64'));
  return {ordinal,bytes:buf.length,digest,transfer:opened.id};
}

test('a club exported by our own v3 path restores through our own commit',async()=>{
  const owner='rt-owner',actor='rt-actor';
  const state=await seed(owner,clubState(3));
  await real.query('INSERT INTO gymos.gym_photos(owner_id,member_id,content) VALUES($1,$2,$3)',[owner,state.members[0].id,JPEG]);
  // export, exactly as the route does
  const exp=await buildCoreBuffer(owner);
  const photoPages=[];let pc=null;
  for(;;){const r=await nextPhotoPage(owner,pc);if(r.done&&!Object.keys(r.page||{}).length)break;photoPages.push(r.page);pc=r.nextCursor;if(r.done)break;}
  const eventPages=[];let ec=null;
  for(;;){const r=await nextEventPage(owner,ec);if(r.done&&!r.page.length)break;eventPages.push(r.page);ec=r.nextCursor;if(r.done)break;}
  const photos=await photoCount(owner),events=await archiveCount(owner);
  assert.equal(photoPages.reduce((a,p)=>a+Object.keys(p).length,0),photos,'export staged every photo');
  assert.equal(eventPages.reduce((a,p)=>a+p.length,0),events,'export staged every archived event');
  // import those exact bytes
  const session=await createSession(owner,actor,'upload');
  const coreRef=await stage(owner,actor,session,'core',0,exp.buffer);
  const photoRefs=[];for(const [i,p] of photoPages.entries())photoRefs.push(await stage(owner,actor,session,'photos',i,Buffer.from(JSON.stringify(p),'utf8')));
  const eventRefs=[];for(const [i,p] of eventPages.entries())eventRefs.push(await stage(owner,actor,session,'events',i,Buffer.from(JSON.stringify(p),'utf8')));
  const rest={format:'gymos-backup',version:3,tenant:owner,createdAt:new Date().toISOString(),revision:exp.revision,core:{bytes:coreRef.bytes,digest:coreRef.digest},photos:{count:photos,pages:photoRefs},events:{count:events,pages:eventRefs}};
  const manifest=validateManifest({...rest,digest:sha(Buffer.from(JSON.stringify(rest)))});
  const current=await readEntityCore(owner);
  assert.equal(await commitRestoreV3(owner,actor,session,manifest,current),true,'our own export restores through our own commit');
  const after=await readEntityCore(owner);
  assert.equal(after.state.members.length,3,'members survive the round trip');
  assert.equal(await photoCount(owner),1,'the photo survives the round trip');
});

// Production archives carry WebP portraits. The same round trip has to hold for them: a photo
// the export wrote as WebP must survive the restore's own pre-validation.
test('a club whose portraits are WebP also restores through our own commit',async()=>{
  const sharp=(await import('sharp')).default;
  const webp='data:image/webp;base64,'+(await sharp({create:{width:64,height:64,channels:3,background:'#468'}}).webp({quality:80}).toBuffer()).toString('base64');
  process.env.NEXT_PUBLIC_PHOTO_WEBP='1';
  const owner='rt-webp',actor='rt-webp-actor';
  const state=await seed(owner,clubState(2));
  await real.query('INSERT INTO gymos.gym_photos(owner_id,member_id,content) VALUES($1,$2,$3)',[owner,state.members[0].id,webp]);
  const exp=await buildCoreBuffer(owner);
  const photoPages=[];let pc=null;
  for(;;){const r=await nextPhotoPage(owner,pc);if(r.done&&!Object.keys(r.page||{}).length)break;photoPages.push(r.page);pc=r.nextCursor;if(r.done)break;}
  const photos=await photoCount(owner),events=await archiveCount(owner);
  const session=await createSession(owner,actor,'upload');
  const coreRef=await stage(owner,actor,session,'core',0,exp.buffer);
  const photoRefs=[];for(const [i,p] of photoPages.entries())photoRefs.push(await stage(owner,actor,session,'photos',i,Buffer.from(JSON.stringify(p),'utf8')));
  const rest={format:'gymos-backup',version:3,tenant:owner,createdAt:new Date().toISOString(),revision:exp.revision,core:{bytes:coreRef.bytes,digest:coreRef.digest},photos:{count:photos,pages:photoRefs},events:{count:events,pages:[]}};
  const manifest=validateManifest({...rest,digest:sha(Buffer.from(JSON.stringify(rest)))});
  assert.equal(await commitRestoreV3(owner,actor,session,manifest,await readEntityCore(owner)),true,'a WebP portrait restores from our own export');
});
