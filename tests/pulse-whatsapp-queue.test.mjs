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
