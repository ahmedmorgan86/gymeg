import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {MESSAGES_PAGE,parseMessageCursor,readMessagePage} from '../app/lib/whatsapp-messages-page.ts';

// A real Postgres (PGlite) with the full migration chain applied, so this also proves the new
// index migration applies cleanly. The conversation is read the way the inbox reads it now,
// and the result is compared with the query the inbox used to run: every message, in order,
// no gaps and no repeats.

const OWNER='tenant-messages';
const BRANCH='main';
const INBOX='11111111-1111-4111-8111-111111111111';
const OTHER='22222222-2222-4222-8222-222222222222';
const TOTAL=250;

let db;
before(async()=>{
  db=await bootstrapDb();
  await db.exec("SELECT set_config('app.messaging_worker','1',false)");
  // 250 messages, and every third one shares a timestamp with its neighbour: the tie the id
  // has to break, or a cursor page drops one message and repeats another.
  const insert=db.query.bind(db);
  for(let i=1;i<=TOTAL;i+=1){
    const at=new Date(Date.UTC(2026,10,1,0,0,0)+Math.floor((i-1)/3)*60000);
    await insert('INSERT INTO gymos.whatsapp_messages(owner_id,id,inbox_id,branch,direction,provider,body,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [OWNER,`m${String(i).padStart(3,'0')}`,INBOX,BRANCH,i%2?'inbound':'outbound','wppconnect',`message ${i}`,i%2?'received':'sent',at]);
  }
  // A second conversation in the same branch must never leak into this one.
  for(let i=1;i<=5;i+=1){
    await insert('INSERT INTO gymos.whatsapp_messages(owner_id,id,inbox_id,branch,direction,provider,body,status,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [OWNER,`x${i}`,OTHER,BRANCH,'inbound','wppconnect',`other ${i}`,'received',new Date(Date.UTC(2026,10,1,0,0,i))]);
  }
});
after(async()=>{await db?.close();});

/** What the inbox ran before: the first hundred messages of the thread, oldest first. */
const oldQuery=async()=>(await db.query(
  'SELECT id FROM gymos.whatsapp_messages WHERE owner_id = $1 AND inbox_id = $2 AND branch = $3 ORDER BY created_at ASC LIMIT 100',
  [OWNER,INBOX,BRANCH])).rows.map(r=>r.id);

/** Every message of the thread by OFFSET, oldest first: the full truth to compare against. */
const everythingByOffset=async()=>{
  const ids=[];
  for(let page=1;;page+=1){
    const rows=(await db.query(
      'SELECT id FROM gymos.whatsapp_messages WHERE owner_id = $1 AND inbox_id = $2 AND branch = $3 ORDER BY created_at ASC, id ASC LIMIT 50 OFFSET $4',
      [OWNER,INBOX,BRANCH,(page-1)*50])).rows.map(r=>r.id);
    ids.push(...rows);
    if(rows.length<50)break;
  }
  return ids;
};

/** Walk the new reader from the newest page backwards, then put the pages in reading order. */
async function everythingByCursor(){
  const pages=[];
  let before=null;
  for(;;){
    const page=await readMessagePage(db,{owner:OWNER,inboxId:INBOX,branch:BRANCH,before});
    pages.unshift(page.messages.map(m=>m.id));
    if(!page.more)break;
    before=page.before;
    assert.ok(before,'a page that has more must carry a cursor');
  }
  return pages.flat();
}

test('the first page is the newest messages, not the oldest',async()=>{
  const page=await readMessagePage(db,{owner:OWNER,inboxId:INBOX,branch:BRANCH});
  assert.equal(page.messages.length,MESSAGES_PAGE);
  assert.equal(page.messages[page.messages.length-1].id,`m${String(TOTAL).padStart(3,'0')}`,'the last message of the thread is on the first page');
  assert.ok(page.more);
  // The old query is the bug in one line: it never showed the newest message at all.
  const old=await oldQuery();
  assert.ok(!old.includes(`m${String(TOTAL).padStart(3,'0')}`),'the old read hid the newest message');
});

test('walking the cursor reproduces every message, in order, with no gaps and no repeats',async()=>{
  const byCursor=await everythingByCursor();
  const byOffset=await everythingByOffset();
  assert.equal(byCursor.length,TOTAL);
  assert.deepEqual(byCursor,byOffset);
  assert.equal(new Set(byCursor).size,TOTAL,'a message was served twice');
});

test('the cursor never crosses into another conversation or branch',async()=>{
  const page=await readMessagePage(db,{owner:OWNER,inboxId:INBOX,branch:BRANCH});
  assert.ok(page.messages.every(m=>!m.id.startsWith('x')),'another conversation leaked in');
  const other=await readMessagePage(db,{owner:OWNER,inboxId:OTHER,branch:BRANCH});
  assert.deepEqual(other.messages.map(m=>m.id),['x1','x2','x3','x4','x5']);
  assert.equal(other.more,false);
});

test('a page that ends the thread says so, and carries no cursor',async()=>{
  let before=null;
  let last=null;
  for(;;){
    last=await readMessagePage(db,{owner:OWNER,inboxId:INBOX,branch:BRANCH,before});
    if(!last.more)break;
    before=last.before;
  }
  assert.equal(last.more,false);
  assert.equal(last.before,null);
  assert.ok(last.messages[0].id,'the last page still holds the oldest messages');
});

test('a malformed cursor is refused, and refusing it never changes which page opens',async()=>{
  for(const junk of ['','nope','||','not-a-date|m001','2026-11-01T00:00:00.000Z|','x'.repeat(300),null,42]){
    assert.equal(parseMessageCursor(junk),null,`refused: ${String(junk)}`);
    const page=await readMessagePage(db,{owner:OWNER,inboxId:INBOX,branch:BRANCH,before:junk});
    assert.equal(page.messages.length,MESSAGES_PAGE,'a refused cursor falls back to the newest page');
  }
});
