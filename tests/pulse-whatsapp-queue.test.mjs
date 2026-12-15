import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const route=readFileSync(new URL('../app/api/workspace/route.ts',import.meta.url),'utf8');
const server=readFileSync(new URL('../app/lib/whatsapp-server.ts',import.meta.url),'utf8');
const fn=server.slice(server.indexOf('export async function enqueuePulseWhatsApp'));
test('the queue is fed only after a persisted pulse.decide with approved === true',()=>{
 const persist=route.indexOf('if(!await persistSpace(ctx.owner,current,state))');
 const hook=route.indexOf("body.operation.type==='pulse.decide'&&body.operation.approved===true");
 assert.ok(persist>0&&hook>persist,'hook must run after the state is saved');
 assert.equal(route.split('enqueuePulseWhatsApp(').length-1,1);
});
test('enqueue guards: connected number, approved item, eligible member, valid phone, opt-out, idempotent row',()=>{
 for(const needle of ["status = 'CONNECTED'","pulse.status !== 'approved'","member.archived","member.demo","whatsappPhone(member.phone)","whatsappOptedOut","ON CONFLICT DO NOTHING","'pulse-approved'"])assert.ok(fn.includes(needle),needle);
 assert.ok(fn.indexOf("'noConnection'")<fn.indexOf('INSERT INTO gymos.whatsapp_outbox'));
 assert.ok(!/UPDATE gymos\.whatsapp_outbox|status\s*=\s*'sent'/.test(fn),'never marks anything sent');
});

// The sweep used to read the entire club to find approved pulse items, and the WhatsApp worker
// calls it every five minutes: 4.4 MB in six pulls, measured on the served build on 15 December.
// It must stay a query for the pulse rows, with the same filter the loop applied, and it must
// still queue through the same call.
test('the approved-pulse sweep reads the pulse collection, not the club',()=>{
  const start=server.indexOf('export async function sweepApprovedPulse');
  assert.ok(start>0,'the sweep must exist');
  const next=server.indexOf('export async function',start+10);
  const sweep=server.slice(start,next>0?next:undefined);
  assert.ok(!/await\s+readSpaceCore\(/.test(sweep),'the sweep must not read the whole club state');
  assert.ok(sweep.includes("collection = 'pulse'"),'it reads the pulse collection');
  assert.ok(sweep.includes("payload->>'status' = 'approved'"),'approved only, as before');
  assert.ok(sweep.includes("payload->>'decidedDay' >= $2"),'the same two-day cutoff');
  assert.ok(sweep.includes('enqueuePulseWhatsApp('),'it still queues through the same call');
});
