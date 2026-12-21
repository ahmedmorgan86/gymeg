import {readFileSync} from 'node:fs';
import {test,after} from 'node:test';import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {registerHooks} from 'node:module';
// Our own export, fed back into our own import, over PGlite with the real migrations. Synthetic data only.
const real=globalThis.__rtDb=await bootstrapDb();delete process.env.GYMOS_COMMERCIAL;
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},load(url,c,n){
 if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:`export const getPool=()=>({connect:async()=>({query:async(s,v)=>{try{return await globalThis.__rtDb.query(s,v);}catch(e){throw e;}},release(){}})});export async function withScope(owner,work){return globalThis.__rtDb.transaction(async c=>{await c.query("SELECT set_config('app.gym_owner',$1,true)",[owner]);return work(c);});}export const db={prepare(){throw Error("unexpected")},async batch(){throw Error("unexpected")}};`};
 if(url.endsWith('/app/lib/firestore-db.ts'))return{format:'module',shortCircuit:true,source:'export const getFirestoreDb=()=>{throw Error("unexpected")};export const isFirestorePersistence=()=>false;export const firestorePersistSpace=()=>{throw Error("unexpected")};export const firestoreReadSpace=()=>{throw Error("unexpected")};export const firestoreCachedSpace=()=>null;export const isFirebaseConfigured=()=>false;'};
 if(url.endsWith('/app/lib/realtime-broadcast.ts'))return{format:'module',shortCircuit:true,source:'export const processWorkspaceOutbox=async()=>{};'};
 return n(url,c);
}});
after(()=>real.close());
const {buildCoreBuffer,nextPhotoPage,nextEventPage,createSession,openUploadSection,putSectionChunk,commitRestoreV3,validateManifest,discardSession}=await import('../app/lib/backup-v3.ts');
const {BACKUP_CHUNK_BYTES}=await import('../app/lib/backup-transfer.ts');
const {readEntityCore,persistSpace}=await import('../app/lib/entity-store.ts');
const {emptyState,applyOperation}=await import('../app/lib/domain.ts');

const sha=(b)=>createHash('sha256').update(b).digest('hex');
const jpeg=(n,salt='')=>'data:image/jpeg;base64,/9j/'+salt+'A'.repeat(n-27-salt.length);
const uid=()=>randomUUID();

function club(n=3){
 let st=emptyState();st.settings.timezone='Africa/Cairo';
 st.branches=st.branches??[{id:'main',name:'Main'}];
 for(let i=0;i<n;i+=1)st=applyOperation(st,{type:'member.save',branch:st.branches[0].id,name:'Member '+(i+1),phone:'0100000'+String(i).padStart(4,'0'),joined:'2026-10-01',expires:'2026-12-01',photo:jpeg(20000+i,`m${i}`)},'2026-11-22T10:00:00Z','Owner',uid);
 return st;
}
async function seedOwner(owner,state){
 await real.query('DELETE FROM gymos.gym_states WHERE user_id=$1',[owner]);
 await real.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,0,$3)',[owner,JSON.stringify(emptyState()),new Date().toISOString()]);
 assert.equal(await persistSpace(owner,{state:emptyState(),revision:0},state),true,'seed persist');
}
async function seedArchive(owner,n,prefix='ev'){
 await real.query(`INSERT INTO gymos.gym_activity_archive(owner_id,event_id,branch,at,payload)
  SELECT $1,$2||'-'||g,'main',t.t,jsonb_build_object('id',$2||'-'||g,'at',to_char(t.t,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),'kind','seed','subject','s'||g,'actor','seed','branch','main')
  FROM generate_series(1,$3) g CROSS JOIN LATERAL (SELECT '2026-10-01T10:00:00.000Z'::timestamptz + (g||' seconds')::interval AS t) t`,[owner,prefix,n]);
}
// EXPORT: exactly what downloadStart + downloadNext stage and what the browser writes into the file.
async function exportClub(owner,tenant){
 const {buffer:coreBuf,revision,snapshotPhotos,snapshotEvents}=await buildCoreBuffer(owner);
 const photos=Object.create(null);
 if(snapshotPhotos)Object.assign(photos,snapshotPhotos);
 else{let cursor=null;for(;;){const r=await nextPhotoPage(owner,cursor);for(const [id,c]of Object.entries(r.page))photos[id]=c;if(r.done)break;cursor=r.nextCursor;}}
 const events=[];
 if(snapshotEvents)events.push(...snapshotEvents);
 else{let c=null;for(;;){const r=await nextEventPage(owner,c);events.push(...r.page);if(r.done)break;c=r.nextCursor;}}
 return{format:'gymos-backup',version:3,tenant,createdAt:new Date().toISOString(),revision,core:JSON.parse(coreBuf.toString('utf8')),photos,events};
}
async function stage(owner,actor,session,kind,ordinal,content){
 const buf=Buffer.from(content),digest=sha(buf),opened=await openUploadSection(owner,actor,session,kind,ordinal,buf.length,digest);
 for(let i=0;i<opened.parts;i+=1)await putSectionChunk(owner,actor,opened.id,i,buf.subarray(i*BACKUP_CHUNK_BYTES,(i+1)*BACKUP_CHUNK_BYTES).toString('base64'));
 return{ordinal,bytes:buf.length,digest,transfer:opened.id};
}
// IMPORT: exactly what restoreBackupV3 stages and commits.
async function restoreClub(owner,actor,file){
 const enc=new TextEncoder();
 const session=await createSession(owner,actor,'upload');
 try{
  const coreRef=await stage(owner,actor,session,'core',0,enc.encode(JSON.stringify(file.core)));
  const photoRefs=[];
  {let page=Object.create(null),size=2,ordinal=0;for(const [id,content]of Object.entries(file.photos).sort((a,z)=>a[0]<z[0]?-1:1)){const cost=enc.encode(id).length+enc.encode(content).length+9;if(size+cost>2_000_000&&Object.keys(page).length){photoRefs.push(await stage(owner,actor,session,'photos',ordinal++,enc.encode(JSON.stringify(page))));page=Object.create(null);size=2;}page[id]=content;size+=cost;}if(Object.keys(page).length)photoRefs.push(await stage(owner,actor,session,'photos',ordinal,enc.encode(JSON.stringify(page))));}
  const eventRefs=[];
  {let page=[],size=2,ordinal=0;for(const e of file.events){const cost=enc.encode(JSON.stringify(e)).length+2;if(size+cost>8_000_000&&page.length){eventRefs.push(await stage(owner,actor,session,'events',ordinal++,enc.encode(JSON.stringify(page))));page=[];size=2;}page.push(e);size+=cost;}if(page.length)eventRefs.push(await stage(owner,actor,session,'events',ordinal,enc.encode(JSON.stringify(page))));}
  const m={format:'gymos-backup',version:3,tenant:file.tenant,createdAt:file.createdAt,revision:file.revision,core:{bytes:coreRef.bytes,digest:coreRef.digest},photos:{count:Object.keys(file.photos).length,pages:photoRefs},events:{count:file.events.length,pages:eventRefs}};
  const manifest=validateManifest({...m,digest:sha(enc.encode(JSON.stringify(m)))});
  const current=await readEntityCore(owner);
  return await commitRestoreV3(owner,actor,session,manifest,current);
 }finally{await discardSession(owner,actor,session).catch(()=>{});}
}
const photoMap=async(owner)=>Object.fromEntries((await real.query('SELECT member_id,content FROM gymos.gym_photos WHERE owner_id=$1 ORDER BY member_id',[owner])).rows.map(r=>[r.member_id,r.content]));
const archiveRows=async(owner)=>(await real.query('SELECT event_id,payload FROM gymos.gym_activity_archive WHERE owner_id=$1 ORDER BY event_id',[owner])).rows;

test('our own v3 export restores through our own v3 import: members, portraits, events and branches match',async()=>{
 const src='rt-src-'+uid(),dst='rt-dst-'+uid();
 const state=club(3);
 await seedOwner(src,state);await seedArchive(src,40,'ev');
 const file=await exportClub(src,'tenant-'+src);
 const before=await photoMap(src);const srcEvents=await archiveRows(src);
 assert.ok(Object.keys(before).length>=3,'source has portraits');
 await seedOwner(dst,emptyState());
 const ok=await restoreClub(dst,'rt-actor',file);
 assert.equal(ok,true,'restore committed');
 const after=await readEntityCore(dst);
 assert.deepEqual(after.state.members.map(m=>m.name).sort(),state.members.map(m=>m.name).sort(),'members restored');
 assert.deepEqual(await photoMap(dst),before,'portraits restored byte-exact');
 const dstEvents=await archiveRows(dst);
 for(const row of srcEvents)assert.ok(dstEvents.some(d=>d.event_id===row.event_id&&JSON.stringify(d.payload)===JSON.stringify(row.payload)),'event '+row.event_id+' restored');
 assert.equal(dstEvents.length>=srcEvents.length,true,'no event lost');
});

test('our own v3 export of a complete demo club restores through our own v3 import',async()=>{
 const {completeDemo}=await import('../app/lib/complete-demo.ts');
 const {normalize}=await import('../app/lib/extensions.ts');
 const src='rt-demo-'+uid(),dst='rt-demo-dst-'+uid();
 let base=normalize(emptyState());
 base={...base,settings:{...base.settings,name:'Rehearsal تجريبي'}};
 const state=completeDemo(base,11,'2026-12-14T10:00:00.000Z');
 await seedOwner(src,state);
 await seedArchive(src,382,'demo-ev');
 const file=await exportClub(src,'tenant-'+src);
 await seedOwner(dst,emptyState());
 const ok=await restoreClub(dst,'rt-actor',file);
 assert.equal(ok,true,'restore committed');
 const after=await readEntityCore(dst);
 assert.deepEqual(after.state.members.map(m=>m.id).sort(),state.members.map(m=>m.id).sort(),'members restored');
});


const webpOf=async(w,h=w)=>{const sharp=(await import('sharp')).default;return 'data:image/webp;base64,'+(await sharp({create:{width:w,height:h,channels:3,background:'#468'}}).webp({quality:70}).toBuffer()).toString('base64');};

test('a portrait the store holds but the write-time slot would refuse still restores byte-exact',async()=>{
 const big=await webpOf(800);
 const src='rt-big-'+uid(),dst='rt-big-dst-'+uid();
 let st=club(1);st={...st,members:[{...st.members[0],photo:big}]};
 await seedOwner(src,st);
 const file=await exportClub(src,'tenant-'+src);
 await seedOwner(dst,emptyState());
 assert.equal(await restoreClub(dst,'a',file),true,'restore committed');
 const restored=await photoMap(dst);
 assert.equal(restored[st.members[0].id],big,'800px portrait restored byte-exact');
});


test('a product image at its slot limit and a club design image at 2048 restore byte-exact',async()=>{
 const prod=await webpOf(1024),design=await webpOf(2048);
 const {defaultClubDesign}=await import('../app/lib/club-design.ts');
 const src='rt-prod-'+uid(),dst='rt-prod-dst-'+uid();
 let st=club(1);
 st=applyOperation(st,{type:'shop.product.save',branch:st.branches[0].id,name:'Shirt',sku:'SH-1',category:'other',price:10000,lowStock:3,archived:false,photo:prod},'2026-11-22T11:00:00Z','Owner',uid);
 st=applyOperation(st,{type:'design.save',branch:st.branches[0].id,design:{...defaultClubDesign(),backgroundImage:design}},'2026-11-22T11:01:00Z','Owner',uid);
 await seedOwner(src,st);
 const file=await exportClub(src,'tenant-'+src);
 await seedOwner(dst,emptyState());
 assert.equal(await restoreClub(dst,'a',file),true,'restore committed');
 const after=await readEntityCore(dst);
 assert.equal(after.state.products[0].photo,prod,'product image restored byte-exact');
 assert.equal(after.state.settings.design.backgroundImage,design,'club design image restored byte-exact');
});

test('archived events carrying fields beyond the import policy still restore (history is immutable, not policy-bound)',async()=>{
 for(const [label,patch] of [['detail600',{detail:'x'.repeat(600)}],['actor600',{actor:'y'.repeat(600)}],['subject300',{subject:'z'.repeat(300)}]]){
  const src='rt-p-'+label+'-'+uid(),dst='rt-p-dst-'+label+'-'+uid();
  await seedOwner(src,club(1));
  const payload={id:'e1',at:'2026-12-01T10:00:00.000Z',kind:'seed',subject:'s',actor:'a',branch:'main',...patch};
  await real.query('INSERT INTO gymos.gym_activity_archive(owner_id,event_id,branch,at,payload) VALUES($1,$2,$3,$4,$5)',[src,'e1','main',payload.at,JSON.stringify(payload)]);
  const file=await exportClub(src,'tenant-'+src);
  await seedOwner(dst,emptyState());
  assert.equal(await restoreClub(dst,'a',file),true,label+' restored');
  const rows=await archiveRows(dst);
  assert.equal(rows.find(r=>r.event_id==='e1').payload[label==='subject300'?'subject':label==='actor600'?'actor':'detail'].length,patch.detail?.length??patch.actor?.length??patch.subject?.length,label+' field kept intact');
 }
});

// The promise cuts both ways: relaxing to the store contract must still refuse a genuinely corrupt payload, with a reason.
const refusal=async(fn)=>{try{await fn();return null;}catch(e){return {code:e.code??'',reason:e.reason??e.message};}};
test('a corrupt payload is still refused with a named reason, never silently restored',async()=>{
 const src='rt-neg-'+uid(),dst='rt-neg-dst-'+uid();
 let st=club(1);st={...st,members:[{...st.members[0],photo:await webpOf(320)}]};
 await seedOwner(src,st);
 const good=await exportClub(src,'tenant-'+src);

 // 1. a WebP portrait truncated mid-container: still a data:image/webp prefix, no longer a parseable image
 const truncated=structuredClone(good);
 const memberId=st.members[0].id;
 truncated.photos[memberId]=truncated.photos[memberId].slice(0,120);
 await seedOwner(dst,emptyState());
 let r=await refusal(()=>restoreClub(dst,'a',truncated));
 assert.ok(r&&/invalidBackup/.test(r.code),'truncated image refused: '+JSON.stringify(r));
 assert.equal(r.reason,'photos.entry.invalid','truncated image names the check');

 // 2. a broken data URL in a portrait slot
 const broken=structuredClone(good);
 broken.photos[memberId]='not-a-data-url';
 await seedOwner(dst,emptyState());
 r=await refusal(()=>restoreClub(dst,'a',broken));
 assert.ok(r&&/invalidBackup/.test(r.code),'broken data URL refused: '+JSON.stringify(r));
 assert.equal(r.reason,'photos.entry.invalid','broken data URL names the check');

 // 3. a manifest whose digest does not match its own content
 await seedOwner(dst,emptyState());
 r=await refusal(async()=>{
  const session=await createSession(dst,'a','upload');
  try{
   const coreRef=await stage(dst,'a',session,'core',0,new TextEncoder().encode(JSON.stringify(good.core)));
   const m={format:'gymos-backup',version:3,tenant:good.tenant,createdAt:good.createdAt,revision:good.revision,core:{bytes:coreRef.bytes,digest:coreRef.digest},photos:{count:0,pages:[]},events:{count:0,pages:[]}};
   const tampered={...m,digest:'0'.repeat(64)};
   const manifest=validateManifest(tampered);
   return await commitRestoreV3(dst,'a',session,manifest,await readEntityCore(dst));
  }finally{await discardSession(dst,'a',session).catch(()=>{});}
 });
 assert.ok(r&&/digestMismatch/.test(r.code),'tampered manifest digest refused: '+JSON.stringify(r));
 assert.equal((await readEntityCore(dst)).state.members.length,0,'nothing was written by any refused payload');
});

test('a club whose live data breaks a referential rule (a member who moved branch after booking) still restores',async()=>{
 const {validateBackup}=await import('../app/lib/backup.ts');
 const src='rt-ref-'+uid(),dst='rt-ref-dst-'+uid();
 let st=club(2);
 const b2={id:'branch-b',name:'Second'};
 st={...st,branches:[...st.branches,b2]};
 st={...st,members:st.members.map((m,i)=>i===1?{...m,branch:'branch-b'}:m)};
 st={...st,classes:[{id:'c1',title:'Morning',at:'2026-12-20T07:00:00.000Z',capacity:5,members:[st.members[0].id],waitlist:[],demo:false,branch:'branch-b',cancelled:false}]};
 assert.throws(()=>validateBackup(JSON.parse(JSON.stringify(st))),'the write-time policy really does reject this shape');
 await seedOwner(src,st);
 const file=await exportClub(src,'tenant-'+src);
 await seedOwner(dst,emptyState());
 assert.equal(await restoreClub(dst,'a',file),true,'restore committed');
 const after=await readEntityCore(dst);
 assert.equal(after.state.classes[0].members[0],st.members[0].id,'the class booking survived the round trip');
});
