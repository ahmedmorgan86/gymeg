import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {readListPage} from '../app/lib/whatsapp-lists.ts';

// The inbox, the send log and the audit trail each used to stop at a fixed LIMIT with no way
// past it. They page by cursor now, and this proves the cursor serves exactly what a page
// number served: same rows, same order, no gaps, no repeats, on a real Postgres (PGlite) with
// the full migration chain applied.

const OWNER='tenant-lists';
const BRANCH='main';
const OTHER_BRANCH='branch-b';
const SIZE=20;

let db;
before(async()=>{
  db=await bootstrapDb();
  await db.exec("SELECT set_config('app.messaging_worker','1',false)");
  // The outbox carries a foreign key to the owner's workspace row.
  await db.query("INSERT INTO gymos.gym_states(user_id,payload,revision,updated_at) VALUES($1,'{}',0,now())",[OWNER]);
  // 45 outbox rows, and every third shares its updated_at with its neighbour: the tie the id
  // has to break. Plus rows of another branch that must never appear.
  for(let i=1;i<=45;i+=1){
    const at=new Date(Date.UTC(2026,11,1,0,0,0)+Math.floor((i-1)/3)*60000);
    await db.query('INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,payload,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [OWNER,`o${String(i).padStart(3,'0')}`,BRANCH,`m${i}`,'rule',String(i),'sent','{}',at]);
    if(i%9===0)await db.query('INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,payload,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [OWNER,`b${i}`,OTHER_BRANCH,`m${i}`,'rule-b',String(i),'sent','{}',at]);
  }
  for(let i=1;i<=33;i+=1){
    const at=new Date(Date.UTC(2026,11,2,0,0,0)+Math.floor((i-1)/4)*60000);
    await db.query('INSERT INTO gymos.whatsapp_inbox(owner_id,id,branch,phone_hash,display_phone,last_message_at,created_at) VALUES($1,$2,$3,$4,$5,$6,$6)',
      [OWNER,`c${String(i).padStart(3,'0')}`,BRANCH,`h${i}`,`2010000${i}`,at]);
  }
  for(let i=1;i<=25;i+=1){
    const at=new Date(Date.UTC(2026,11,3,0,0,0)+i*1000);
    await db.query('INSERT INTO gymos.whatsapp_audit_logs(owner_id,id,branch,actor,action,detail,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',
      [OWNER,`a${String(i).padStart(3,'0')}`,BRANCH,'owner','rule.save',`detail ${i}`,at]);
  }
});
after(async()=>{await db?.close();});

const LISTS=[
  ['outbox', {table:'gymos.whatsapp_outbox', select:'id,member_id,status,updated_at', at:'updated_at'}],
  ['inbox', {table:'gymos.whatsapp_inbox', select:'id, display_phone, last_message_at', at:'last_message_at'}],
  ['audit', {table:'gymos.whatsapp_audit_logs', select:'id, actor, action, created_at', at:'created_at'}],
];

const ids=(rows)=>rows.map(r=>r.id);

async function byOffset(list){
  const out=[];
  for(let page=1;;page+=1){
    const rows=(await db.query(
      `SELECT ${list.select} FROM ${list.table} WHERE owner_id=$1 AND branch=$2 ORDER BY ${list.at} DESC, id DESC LIMIT ${SIZE} OFFSET ${(page-1)*SIZE}`,
      [OWNER,BRANCH])).rows;
    out.push(...ids(rows));
    if(rows.length<SIZE)break;
  }
  return out;
}

async function byCursor(list){
  const out=[];
  let before=null;
  for(;;){
    const page=await readListPage(db,{...list,owner:OWNER,branch:BRANCH,size:SIZE,before});
    out.push(...ids(page.rows));
    if(!page.more)break;
    assert.ok(page.next,'a page with more must carry a cursor');
    before=page.next;
  }
  return out;
}

for(const [label,list] of LISTS){
  test(`${label}: the cursor serves the same rows in the same order as page numbers`,async()=>{
    const offset=await byOffset(list);
    const cursor=await byCursor(list);
    assert.deepEqual(cursor,offset);
    assert.equal(new Set(cursor).size,cursor.length,'a row was served twice');
  });

  test(`${label}: a row written between two pages does not shift the page`,async()=>{
    const first=await readListPage(db,{...list,owner:OWNER,branch:BRANCH,size:SIZE});
    const seen=ids(first.rows);
    // A new row lands on top while the reader is on the first page: with OFFSET the next page
    // would repeat the row that slid down into it.
    const stamp=new Date().toISOString();
    if(label==='outbox')await db.query('INSERT INTO gymos.whatsapp_outbox(owner_id,id,branch,member_id,rule_id,occurrence,status,payload,updated_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[OWNER,'new-top',BRANCH,'m1','rule','new','sent','{}',stamp]);
    if(label==='inbox')await db.query('INSERT INTO gymos.whatsapp_inbox(owner_id,id,branch,phone_hash,display_phone,last_message_at,created_at) VALUES($1,$2,$3,$4,$5,$6,$6)',[OWNER,'new-top',BRANCH,'hnew','20100099999',stamp]);
    if(label==='audit')await db.query('INSERT INTO gymos.whatsapp_audit_logs(owner_id,id,branch,actor,action,detail,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[OWNER,'new-top',BRANCH,'owner','rule.save','newest',stamp]);
    const second=await readListPage(db,{...list,owner:OWNER,branch:BRANCH,size:SIZE,before:first.next});
    assert.ok(!ids(second.rows).some(id=>seen.includes(id)),'the second page repeated a row the reader already had');
    assert.ok(ids(second.rows).length>0);
  });
}

test('the lists never cross into another branch',async()=>{
  const outbox=await byCursor({table:'gymos.whatsapp_outbox',select:'id,member_id,status,updated_at',at:'updated_at'});
  assert.ok(outbox.every(id=>!id.startsWith('b')),'another branch leaked in');
});

test('a malformed cursor opens the newest page instead of guessing',async()=>{
  const list={table:'gymos.whatsapp_inbox',select:'id, last_message_at',at:'last_message_at'};
  const newest=await readListPage(db,{...list,owner:OWNER,branch:BRANCH,size:SIZE});
  for(const junk of ['','nope','||','2026-01-01T00:00:00.000Z|',null,7,'x'.repeat(300)]){
    const page=await readListPage(db,{...list,owner:OWNER,branch:BRANCH,size:SIZE,before:junk});
    assert.deepEqual(ids(page.rows),ids(newest.rows),`junk cursor ${String(junk)} changed the page`);
  }
});
