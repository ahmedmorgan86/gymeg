// The club.delete path against a real database (PGlite): the runtime role cannot delete a state
// row, the definer function can, and a state row that survives makes the whole delete fail loudly.
//
// Why this suite exists: on 2026-12-22 gymos_app held DELETE on gymos.gym_states (db/postgres.sql
// line 20, blanket), and the only production path that used it - the platform owner's club.delete
// in app/lib/commercial.ts - ran it inside a savepoint whose catch was empty. A refused DELETE
// would have been swallowed, the club's data rows deleted, the state row left behind, and the
// platform owner told the club was gone. The grant is narrowed to a definer function now, and the
// step that removes the state row is not allowed to fail quietly.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';

const db=globalThis.__clubDeleteDb=await bootstrapDb();
const firestoreStub=specifier=>specifier.endsWith('/firestore-commercial')||specifier.endsWith('/firestore-commercial.ts')
  ?{url:'data:text/javascript,const no=async()=>{throw new Error("firestore is not used in this suite")};export const firebaseAction=no,firebaseClub=no,firebaseDirectory=no;',shortCircuit:true}
  :specifier.endsWith('/firestore-db')||specifier.endsWith('/firestore-db.ts')
  ?{url:'data:text/javascript,export const isFirestorePersistence=()=>false;export const getFirestoreDb=()=>{throw new Error("firestore is not used in this suite")};',shortCircuit:true}
  :null;
registerHooks({
  resolve(specifier,context,next){
    if(specifier==='server-only')return{url:'data:text/javascript,export{}',shortCircuit:true};
    const stubbed=firestoreStub(specifier);if(stubbed)return stubbed;
    try{return next(specifier,context);}catch(error){if(error.code==='ERR_MODULE_NOT_FOUND'&&specifier.startsWith('.')&&!/\.[a-z]+$/i.test(specifier))return next(specifier+'.ts',context);throw error;}
  },
  load(url,context,next){
    // The app asks for one pool; this suite hands it the embedded database the same way the other
    // PGlite suites do.
    if(url.endsWith('/app/lib/database.ts'))return{format:'module',shortCircuit:true,source:'export const getPool=()=>({connect:async()=>({query:(sql,values)=>globalThis.__clubDeleteDb.query(sql,values),release(){}})});export const isFirebaseConfigured=()=>false;'};
    return next(url,context);
  }
});
const {commercialAction}=await import('../app/lib/commercial.ts');

const ADMIN={userId:'platform-admin-1'};
// The tables club.delete touches (app/lib/commercial.ts). member_code_access is not in the sweep any
// more - it is deleted just before the state row, because it is the one child that does not cascade -
// and it stays in this list so a row it leaves behind is still caught.
const SWEPT=['gymos.invoice_allocation_refs_state','gymos.member_code_access','gymos.member_portal_access','gymos.push_subscriptions','gymos.gym_photos','gymos.gym_entities','gymos.gym_activity_archive','gymos.gym_recovery_photos','gymos.gym_recovery','gymos.gym_access','gymos.workspace_events','gymos.workspace_outbox','gymos.member_faces','gymos.whatsapp_outbox','gymos.whatsapp_rules','gymos.whatsapp_connections','gymos.whatsapp_sessions','gymos.whatsapp_messages','gymos.whatsapp_inbound_dedup','gymos.gym_invites','gymos.gym_entity_counters','gymos.gym_member_summaries','gymos.gym_owner_version','gymos.membership_cards','gymos.card_number_counters','gymos.invoice_allocation_refs','gymos.gym_backup_transfers','gymos.gym_backup_sections','gymos.gym_backup_sessions'];
const TENANT_SCOPED=['gymos.support_requests','gymos.trial_claims','gymos.subscription_events','gymos.activation_requests','gymos.tenant_licenses','gymos.tenant_memberships'];

// Every row still carrying either key, in every table the delete touches. Tables this database does
// not have are reported as absent rather than silently skipped.
async function rowsForKey(table,key){
  const name=table.replace('gymos.','');
  const cols=(await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='gymos' AND table_name=$1",[name])).rows.map(r=>r.column_name);
  if(!cols.length)return{table,absent:true};
  const col=['user_id','owner_id','tenant_id'].find(c=>cols.includes(c));
  if(!col)return{table,col:null,rows:0};
  const {rows}=await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${col}=$1`,[key]);
  return{table,col,rows:rows[0].n};
}

async function orphans(keys){
  const left=[];
  for(const table of [...SWEPT,...TENANT_SCOPED])for(const key of keys){const found=await rowsForKey(table,key);if(found.rows>0)left.push(`${table}.${found.col}=${key} (${found.rows})`);}
  return left;
}

async function seedClub(target,id,key){
  await target.query('INSERT INTO gymos.tenants(id,storage_key,name,created_by) VALUES($1,$2,$3,$4)',[id,key,'Club '+id,'fixture']);
  await target.query('INSERT INTO gymos.tenant_memberships(tenant_id,user_id,role) VALUES($1,$2,$3)',[id,'owner-'+id,'owner']);
  await target.query("INSERT INTO gymos.tenant_licenses(tenant_id,plan_id,mode,status,starts_at,ends_at,limits) VALUES($1,'custom','monthly','active','2026-01-01T00:00:00Z','2027-06-01T00:00:00Z','{\"branches\":5,\"members\":1000,\"staff\":20}')",[id]);
  await target.query("INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,'{}',3,'2026-12-22')",[key]);
  await target.query("INSERT INTO gymos.gym_entities(owner_id,collection,entity_id,position,branch,payload) VALUES($1,'members','m1',0,'main','{\"id\":\"m1\"}')",[key]);
  await target.query("INSERT INTO gymos.gym_access(owner_id,user_id,name,role,branches) VALUES($1,'staff-1','Staff','manager','[\"main\"]')",[key]);
  await target.query("INSERT INTO gymos.gym_activity_archive(owner_id,event_id,branch,at,payload) VALUES($1,'e1','main','2026-12-22','{}')",[key]);
}

test('club.delete removes the club, its state row and every row the sweep touches',async()=>{
  await db.query("INSERT INTO gymos.platform_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING",[ADMIN.userId]);
  await seedClub(db,'t1','gymdel');
  const result=await commercialAction(ADMIN,{action:'club.delete',tenant:'t1',confirm:'DELETE_CLUB',note:'suite'});
  assert.equal(result.ok,true);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymdel'")).rows[0].n,0,'the state row is gone');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.tenants WHERE id='t1'")).rows[0].n,0,'the tenant row is gone');
  assert.deepEqual(await orphans(['gymdel','t1']),[],'no row survives the sweep');
  assert.ok((await db.query("SELECT count(*)::int AS n FROM gymos.commercial_audit WHERE action='club.deleted'")).rows[0].n>=1,'the deletion is audited');
});

test('a club that never opened has no state row and still deletes',async()=>{
  // The function returns how many rows it removed, and 0 means "there was nothing there", not
  // "the delete was refused". A club created and never opened has no gym_states row at all; its
  // delete used to be reported as clubStateNotDeleted even though every other row was swept.
  // What must still fail is a row that survives, which the function raises on itself.
  await seedClub(db,'t3','gymnever');
  await db.query("DELETE FROM gymos.gym_states WHERE user_id='gymnever'");
  const result=await commercialAction(ADMIN,{action:'club.delete',tenant:'t3',confirm:'DELETE_CLUB',note:'never opened'});
  assert.equal(result.ok,true,'a club with no state row still deletes');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.tenants WHERE id='t3'")).rows[0].n,0,'the tenant row is gone');
  assert.deepEqual(await orphans(['gymnever','t3']),[],'and nothing is left behind');
});

test('a club with member code access rows deletes cleanly',async()=>{
  // Every real club that ever issued a member code is in this state, and this is the case the suite
  // did not have: gymos.member_code_access.owner_id references gymos.gym_states(user_id) with no
  // ON DELETE action (20261023213044_member_private_code_sessions.sql:2), the only one of the nine
  // foreign keys onto the state row that does not cascade. Deleting the state row first therefore
  // failed with a foreign key violation - clubStateNotDeleted, 500 - for any club with a code.
  await db.query("INSERT INTO gymos.platform_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING",[ADMIN.userId]);
  await seedClub(db,'t5','gymcodes');
  await db.query("INSERT INTO gymos.member_code_access(owner_id,member_id,branch,code_hash,code_cipher) VALUES('gymcodes','m1','main',$1,'cipher')",['a'.repeat(64)]);
  await db.query("INSERT INTO gymos.member_code_access(owner_id,member_id,branch,code_hash,code_cipher) VALUES('gymcodes','m2','main',$1,'cipher')",['b'.repeat(64)]);
  const result=await commercialAction(ADMIN,{action:'club.delete',tenant:'t5',confirm:'DELETE_CLUB',note:'club with member codes'});
  assert.equal(result.ok,true,'a club with member code access rows deletes');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymcodes'")).rows[0].n,0,'the state row is gone');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.member_code_access WHERE owner_id='gymcodes'")).rows[0].n,0,'its member code rows are gone with it');
  assert.deepEqual(await orphans(['gymcodes','t5']),[],'and nothing is left behind');
});

test('the runtime role cannot delete a state row, and the definer function is how one goes',async()=>{
  // The revoke of the blanket DELETE is not in this branch: it is the box agent's step after a real
  // club.delete is proven on production (the two-step deploy test below applies the same statement
  // locally). What this branch does carry is the function and its grant.
  assert.equal((await db.query("SELECT has_table_privilege('gymos_app','gymos.gym_states','UPDATE') AS yes")).rows[0].yes,true,'UPDATE stays: every save rewrites the row');
  assert.equal((await db.query("SELECT has_function_privilege('gymos_app','gymos.delete_club_state(text)','EXECUTE') AS yes")).rows[0].yes,true,'the runtime role may call the function');
  await db.query("INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES('gymrole','{}',0,'2026-12-22') ON CONFLICT DO NOTHING");
  await db.exec("SET ROLE gymos_app");
  try{
    await db.query("SELECT set_config('app.gym_owner','gymrole',false)");
    const {rows}=await db.query("SELECT gymos.delete_club_state('gymrole') AS removed");
    assert.equal(Number(rows[0].removed),1,'the function removes exactly one row when the session is acting for that club');
  }finally{await db.exec('RESET ROLE');}
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymrole'")).rows[0].n,0);
});

test('a state row that cannot be deleted fails club.delete instead of reporting success',async()=>{
  // A tenant whose storage key is empty: the function refuses it (22023), which is the one way to
  // make this step fail on a database where the delete would otherwise succeed.
  await seedClub(db,'t2','');
  const before=(await db.query("SELECT count(*)::int AS n FROM gymos.gym_entities WHERE owner_id=''")).rows[0].n;
  await assert.rejects(()=>commercialAction(ADMIN,{action:'club.delete',tenant:'t2',confirm:'DELETE_CLUB'}),error=>error.code==='clubStateNotDeleted'&&error.status===500,'the caller is told which step failed');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.tenants WHERE id='t2'")).rows[0].n,1,'the club is still there');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_entities WHERE owner_id=''")).rows[0].n,before,'nothing was deleted on the way to the failure');
});

test('the function will not delete a club the session is not acting for',async()=>{
  // EXECUTE belongs to the role, not to a session condition, so the role alone must not be enough:
  // a worker connection running as gymos_app has to stay unable to empty a club.
  await db.query("INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES('gymother','{}',0,'2026-12-22') ON CONFLICT DO NOTHING");
  await db.exec("SET ROLE gymos_app");
  try{
    await db.query("SELECT set_config('app.gym_owner','gymrole',false)");
    await assert.rejects(()=>db.query("SELECT gymos.delete_club_state('gymother')"),/not acting for this club/i,'a different club is refused');
    await db.query("SELECT set_config('app.gym_owner','',false)");
    await assert.rejects(()=>db.query("SELECT gymos.delete_club_state('gymother')"),/not acting for this club/i,'no club in session is refused');
  }finally{await db.exec('RESET ROLE');}
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymother'")).rows[0].n,1,'the row is still there');
});

test('the function refuses a missing key rather than deleting nothing quietly',async()=>{
  await assert.rejects(()=>db.query('SELECT gymos.delete_club_state($1)',[null]),/storage key is required/);
  await assert.rejects(()=>db.query("SELECT gymos.delete_club_state('')"),/storage key is required/);
});

test('the two-step deploy leaves club.delete working at every step',async()=>{
  // Step 1: the function lands, the old grant is untouched, so the code deployed at that moment keeps
  // working. Step 4: the grant goes only after a real club.delete has been proven with the new code.
  const early=await bootstrapDb({through:'20261222120000_club_delete_state_function.sql'});
  const outer=globalThis.__clubDeleteDb;
  globalThis.__clubDeleteDb=early;
  try{
    assert.equal((await early.query("SELECT has_table_privilege('gymos_app','gymos.gym_states','DELETE') AS yes")).rows[0].yes,true,'after step 1 the old grant is still in place');
    assert.equal((await early.query("SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='gymos' AND p.proname='delete_club_state'")).rows[0].n,1,'after step 1 the function exists');
    await early.query('INSERT INTO gymos.platform_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING',[ADMIN.userId]);
    await seedClub(early,'t3','gymstep');
    assert.equal((await commercialAction(ADMIN,{action:'club.delete',tenant:'t3',confirm:'DELETE_CLUB'})).ok,true,'step 3: the new code deletes through the function');
    assert.equal((await early.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymstep'")).rows[0].n,0,'step 3: the state row is gone');
    // The revoke is the box agent's step 4, not a migration in this branch. These are the statements
    // it runs; the rollback is GRANT DELETE ON gymos.gym_states TO gymos_app.
    await early.exec('REVOKE DELETE ON gymos.gym_states FROM gymos_app;');
    assert.equal((await early.query("SELECT has_table_privilege('gymos_app','gymos.gym_states','DELETE') AS yes")).rows[0].yes,false,'step 4 removes the grant');
    await seedClub(early,'t4','gymstep2');
    assert.equal((await commercialAction(ADMIN,{action:'club.delete',tenant:'t4',confirm:'DELETE_CLUB'})).ok,true,'step 5: club.delete still works after the revoke');
    assert.equal((await early.query("SELECT count(*)::int AS n FROM gymos.gym_states WHERE user_id='gymstep2'")).rows[0].n,0,'step 5: the state row is gone');
  }finally{globalThis.__clubDeleteDb=outer;await early.close();}
});

// Two tables carry an AFTER DELETE trigger on gymos.gym_states: gym_owner_version (the owner's
// change counter) and invoice_allocation_refs_state (the allocation epoch). Both INSERT after the
// delete, so whichever order the sweep runs in, the trigger writes its row after the state row is
// gone. The only order that leaves neither behind is: state row first, then these two. Production
// on 2026-12-22 held 11 orphans in each of them, the same 11 deletions, because gym_states used to
// be swept last.
test('neither trigger-written table keeps a row for a deleted club',async()=>{
  await db.query("INSERT INTO gymos.platform_admins(user_id) VALUES($1) ON CONFLICT DO NOTHING",[ADMIN.userId]);
  await seedClub(db,'t3','gymtrig');
  const result=await commercialAction(ADMIN,{action:'club.delete',tenant:'t3',confirm:'DELETE_CLUB',note:'suite'});
  assert.equal(result.ok,true);
  for(const table of ['gymos.gym_owner_version','gymos.invoice_allocation_refs_state']){
    const cols=(await db.query("SELECT column_name FROM information_schema.columns WHERE table_schema='gymos' AND table_name=$1",[table.replace('gymos.','')])).rows.map(r=>r.column_name);
    assert.ok(cols.length>0,`${table} exists in this database, or the test is not testing it`);
    const col=['owner_id','user_id','tenant_id'].find(c=>cols.includes(c));
    assert.ok(col,`${table} carries the owner key`);
    const {rows}=await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE ${col}='gymtrig'`);
    assert.equal(rows[0].n,0,`${table} keeps no row for the deleted club`);
  }
});

test('a club deleted from SQL directly is still audited, and leaves no version row behind',async()=>{
  // The hole this closes: commercial_audit is written by three functions and by the application's own
  // club.delete. A club removed from a script or from SQL directly wrote nothing, so there was no row,
  // no actor and no time - and the AFTER DELETE trigger's gym_owner_version row stayed behind for
  // ever, because nothing in the database removes it and the application's sweep never ran.
  await seedClub(db,'t9','gymdirect');
  await db.exec("SET ROLE gymos_app");
  try{
    await db.query("SELECT set_config('app.gym_owner','gymdirect',false)");
    await db.query("SELECT set_config('app.actor','',false)");
    const {rows}=await db.query("SELECT gymos.delete_club_state('gymdirect') AS removed");
    assert.equal(Number(rows[0].removed),1,'the state row went');
  }finally{await db.exec('RESET ROLE');}
  const audit=(await db.query("SELECT actor,details FROM gymos.commercial_audit WHERE action='club.deleted' AND details->>'storage_key'='gymdirect'")).rows;
  assert.equal(audit.length,1,'exactly one club.deleted row, for a delete that never went through the application');
  assert.match(String(audit[0].actor),/^role:/,'with no actor in the session, the role that did it is recorded');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM gymos.gym_owner_version WHERE owner_id='gymdirect'")).rows[0].n,0,'the version row is not left behind as an orphan');
});

test('the application writes one club.deleted row per delete, not two',async()=>{
  // The function writes the row now, so the application must stop writing its own - otherwise every
  // real delete is recorded twice and the audit becomes noise.
  await seedClub(db,'t10','gymone');
  const before=(await db.query("SELECT count(*)::int AS n FROM gymos.commercial_audit WHERE action='club.deleted'")).rows[0].n;
  await commercialAction(ADMIN,{action:'club.delete',tenant:'t10',confirm:'DELETE_CLUB',note:'one row'});
  const after=(await db.query("SELECT count(*)::int AS n FROM gymos.commercial_audit WHERE action='club.deleted'")).rows[0].n;
  assert.equal(after-before,1,'one row, not the application row plus the function row');
  const row=(await db.query("SELECT actor,details FROM gymos.commercial_audit WHERE action='club.deleted' AND details->>'storage_key'='gymone'")).rows[0];
  assert.equal(row.actor,ADMIN.userId,'the signed-in platform user is the actor');
  assert.equal(row.details.note,'one row','the confirmation note still lands on the row');
});
