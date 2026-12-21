import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {bootstrapDb} from './db-bootstrap-helpers.mjs';
import {readClubPage,readOrderPage,readCommercialAuditPage} from '../app/lib/commercial-lists.ts';

// The platform owner's directory, requests and audit trail each stopped at a fixed LIMIT
// (500 / 200 / 100) with no way past it. They page by cursor now, and this proves the cursor
// serves exactly the rows a page number served: same rows, same order, no gaps, no repeats.

const SIZE=10;

let db;
before(async()=>{
  db=await bootstrapDb();
  // 25 clubs, each with a licence. Every third club shares its created_at with its neighbour,
  // which is the tie the id has to break.
  for(let i=1;i<=25;i+=1){
    const at=new Date(Date.UTC(2026,10,1)+Math.floor((i-1)/3)*3600000);
    const id=`t${String(i).padStart(3,'0')}`;
    await db.query("INSERT INTO gymos.tenants(id,name,created_at,storage_key,created_by) VALUES($1,$2,$3,$1,'seed')",[id,`Club ${i}`,at]);
    await db.query("INSERT INTO gymos.tenant_licenses(tenant_id,plan_id,mode,status,limits) VALUES($1,'legacy','trial','active','{}'::jsonb)",[id]);
  }
  // 23 activation requests, one open request per club (the table allows only one open each).
  for(let i=1;i<=23;i+=1){
    const at=new Date(Date.UTC(2026,11,1)+Math.floor((i-1)/2)*3600000);
    await db.query("INSERT INTO gymos.activation_requests(id,tenant_id,user_id,plan_id,mode,status,entitlements,currency,created_at) VALUES($1,$2,$1,'legacy','monthly','pending_review','{}'::jsonb,'EGP',$3)",
      [`r${String(i).padStart(3,'0')}`,`t${String(i).padStart(3,'0')}`,at]);
  }
  for(let i=1;i<=21;i+=1){
    const at=new Date(Date.UTC(2026,9,1)+Math.floor((i-1)/4)*3600000);
    await db.query("INSERT INTO gymos.commercial_audit(id,actor,action,at) VALUES($1,'seed','plan.publish',$2)",[`a${String(i).padStart(3,'0')}`,at]);
  }
});
after(async()=>{await db?.close();});

const ids=(rows)=>rows.map(r=>String(r.id));

async function byOffset(sql,at){
  const out=[];
  for(let page=1;;page+=1){
    const rows=(await db.query(`${sql} ORDER BY ${at} DESC, id DESC LIMIT ${SIZE} OFFSET ${(page-1)*SIZE}`)).rows;
    out.push(...ids(rows));
    if(rows.length<SIZE)break;
  }
  return out;
}

async function byCursor(read){
  const out=[];
  let before=null;
  for(;;){
    const page=await read(db,{before,size:SIZE});
    out.push(...ids(page.rows));
    if(!page.more)break;
    assert.ok(page.next,'a page with more must carry a cursor');
    before=page.next;
  }
  return out;
}

test('clubs: the cursor serves the same rows in the same order as page numbers',async()=>{
  const offset=await byOffset('SELECT t.id,t.name,t.created_at,l.* FROM gymos.tenants t JOIN gymos.tenant_licenses l ON l.tenant_id=t.id','t.created_at');
  const cursor=await byCursor(readClubPage);
  assert.deepEqual(cursor,offset);
  assert.equal(new Set(cursor).size,cursor.length);
});

test('activation requests: the cursor serves the same rows in the same order',async()=>{
  const offset=await byOffset('SELECT r.*,r.transfer_day::text AS transfer_day,t.name AS club_name FROM gymos.activation_requests r JOIN gymos.tenants t ON t.id=r.tenant_id','r.created_at');
  const cursor=await byCursor(readOrderPage);
  assert.deepEqual(cursor,offset);
});

test('audit trail: the cursor serves the same rows in the same order',async()=>{
  const offset=await byOffset('SELECT * FROM gymos.commercial_audit','at');
  const cursor=await byCursor(readCommercialAuditPage);
  assert.deepEqual(cursor,offset);
});

test('a malformed cursor opens the newest page instead of guessing',async()=>{
  const newest=await readClubPage(db,{size:SIZE});
  for(const junk of ['','nope','||','2026-01-01T00:00:00.000Z|',null,5,'x'.repeat(300)]){
    const page=await readClubPage(db,{before:junk,size:SIZE});
    assert.deepEqual(ids(page.rows),ids(newest.rows),`junk cursor ${String(junk)} changed the page`);
  }
});
