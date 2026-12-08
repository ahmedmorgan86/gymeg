import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
const db=globalThis.__hotDb=await bootstrapDb();
let selects=[];
registerHooks({
  resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}},
  load(url,ctx,next){if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:`export const getPool=()=>({connect:async()=>({query:(sql,v)=>{globalThis.__sqlLog?.push(sql);return globalThis.__hotDb.query(sql,v)},release(){}})});export const db={};export default {};`};return next(url,ctx);}
});
const {persistSpace,readEntitySpace,readEntitySpaceForWrite,PHOTO_KEPT_PREFIX}=await import('../app/lib/entity-store.ts');
const {applyOperation}=await import('../app/lib/domain.ts');
const {splitState}=await import('../app/lib/entity-state.ts');
import sharp from 'sharp';
const {club,NOW}=await import('./hot-ops-fixture.mjs');
const PHOTO=id=>'data:image/jpeg;base64,'+Buffer.from('photo-body-'+id).toString('base64');
async function seed(owner){
  const s=club(3);for(const m of s.members.slice(0,2))m.photo=PHOTO(m.id);
  const {metadata,entities,photos}=splitState(s);
  await db.query('INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,$2,5,$3)',[owner,JSON.stringify({...metadata,_entityStorage:1,_activityArchive:1}),new Date().toISOString()]);
  for(const e of entities)await db.query('INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,$2,$3,$4,$5,$6)',[owner,e.collection,e.entity_id,e.position,e.branch,JSON.stringify(e.payload)]);
  for(const [id,content] of Object.entries(photos))await db.query('INSERT INTO gymos.gym_photos(owner_id,member_id,content) VALUES($1,$2,$3)',[owner,id,content]);
  return {state:s,ids:Object.keys(photos)};
}
const photoRows=async o=>Object.fromEntries((await db.query('SELECT member_id,content FROM gymos.gym_photos WHERE owner_id=$1',[o])).rows.map(r=>[r.member_id,r.content]));
const idGen=()=>'zzzzzzzz-'+Math.random().toString(36).slice(2).padEnd(20,'a');

test('a write-path read never selects photo bodies and a normal write leaves every photo untouched',async()=>{
  const {ids,state}=await seed('W');const before=await photoRows('W');
  globalThis.__sqlLog=[];
  const cur=await readEntitySpaceForWrite('W');
  assert.ok(!globalThis.__sqlLog.some(q=>/SELECT member_id,content FROM gymos\.gym_photos/.test(q)),'no photo-body SELECT');
  assert.ok(ids.every(id=>cur.state.members.find(m=>m.id===id).photo.startsWith(PHOTO_KEPT_PREFIX)),'placeholders stand in for photos');
  const m=state.members.find(m=>!ids.includes(m.id));
  const next=applyOperation(cur.state,{type:'payment.add',branch:m.branch,id:m.id,minor:100,method:'cash'},NOW,'t',idGen);
  assert.equal(await persistSpace('W',cur,next),true);
  assert.deepEqual(await photoRows('W'),before,'stored photos byte-identical after the write');
});
test('removing a photo or a member still deletes the stored row, and a new photo is written in full',async()=>{
  const {ids}=await seed('X');const cur=await readEntitySpaceForWrite('X');
  const a=applyOperation(cur.state,{type:'member.photo',id:ids[0],photo:null,branch:cur.state.members.find(m=>m.id===ids[0]).branch},NOW,'t',idGen);
  assert.equal(await persistSpace('X',cur,a),true);
  let rows=await photoRows('X');assert.ok(!(ids[0] in rows));assert.ok(ids[1] in rows);
  const cur2=await readEntitySpaceForWrite('X');
  const fresh='data:image/jpeg;base64,'+(await sharp({create:{width:320,height:320,channels:3,background:{r:200,g:60,b:60}}}).jpeg({quality:40}).toBuffer()).toString('base64');
  const b=applyOperation(cur2.state,{type:'member.photo',id:ids[1],photo:fresh,branch:cur2.state.members.find(m=>m.id===ids[1]).branch},NOW,'t',idGen);
  assert.equal(await persistSpace('X',cur2,b),true);
  rows=await photoRows('X');assert.equal(rows[ids[1]],fresh);
});
test('a placeholder can never be stored',async()=>{
  const {ids}=await seed('Y');const cur=await readEntitySpaceForWrite('Y');const bad=structuredClone(cur.state);bad.members.find(m=>m.id===ids[0]).photo=PHOTO_KEPT_PREFIX+'someone-else';
  await assert.rejects(persistSpace('Y',cur,bad));
});
test('the full read still returns the real photo bodies',async()=>{
  const {ids}=await seed('Z');const cur=await readEntitySpace('Z');
  assert.equal(cur.state.members.find(m=>m.id===ids[0]).photo,PHOTO(ids[0]));
});
