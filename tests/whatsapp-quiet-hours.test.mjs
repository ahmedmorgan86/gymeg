import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
 AUTOMATED_WHATSAPP_WINDOW,automatedWhatsAppAllowed,heldAutomatedRowDeliverable,quietHoursSql,quietWindowFor,
} from '../app/lib/whatsapp-quiet-hours.ts';

const CAIRO='Africa/Cairo';
// 2026-12-14 is a Monday. 09:05 and 23:05 Cairo are 07:05Z and 21:05Z.
const at0905='2026-12-14T07:05:00Z';
const at2305='2026-12-14T21:05:00Z';

test('with no setting there is no window: the owner does not want the automation to stop',()=>{
 assert.deepEqual(AUTOMATED_WHATSAPP_WINDOW,{start:0,end:24});
 assert.deepEqual(quietWindowFor(undefined),{start:0,end:24});
 assert.deepEqual(quietWindowFor({}),{start:0,end:24});
 assert.equal(automatedWhatsAppAllowed('2026-12-14T21:05:00Z',CAIRO),true,'23:05 Cairo still sends by default');
 assert.equal(automatedWhatsAppAllowed('2026-12-14T02:05:00Z',CAIRO),true,'04:05 Cairo still sends by default');
 assert.deepEqual(quietWindowFor({whatsappQuietHours:{start:9,end:21}}),{start:9,end:21},'a club window is honoured');
});

test('a broken setting falls back to no window rather than holding everything',()=>{
 assert.deepEqual(quietWindowFor({whatsappQuietHours:{start:21,end:9}}),{start:0,end:24},'backwards window');
 assert.deepEqual(quietWindowFor({whatsappQuietHours:{start:9,end:9}}),{start:0,end:24},'zero-length window');
 assert.deepEqual(quietWindowFor({whatsappQuietHours:{start:-1,end:30}}),{start:0,end:24},'out of range');
 assert.deepEqual(quietWindowFor({whatsappQuietHours:{start:'9',end:'21'}}),{start:9,end:21},'numeric strings still read');
});

test('a club window holds a message at 23:05 and sends it at 09:05',()=>{
 const day={start:9,end:21};
 assert.equal(automatedWhatsAppAllowed(at2305,CAIRO,day),false);
 assert.equal(automatedWhatsAppAllowed(at0905,CAIRO,day),true);
});

test('a club that moves its window is honoured',()=>{
 const night={start:22,end:23};
 assert.equal(automatedWhatsAppAllowed('2026-12-14T20:30:00Z',CAIRO,night),true,'22:30 Cairo is inside a 22-23 window');
 assert.equal(automatedWhatsAppAllowed(at0905,CAIRO,night),false,'09:05 is outside it');
});

test('a message held at 23:00 is still deliverable at 09:05, not dropped',()=>{
 const held={automated:true,scheduledAt:'2026-12-13T21:00:00Z'}; // queued 23:00 Cairo
 const day={start:9,end:21};
 assert.equal(heldAutomatedRowDeliverable(held,at2305,CAIRO,day),false,'not while the window is shut');
 assert.equal(heldAutomatedRowDeliverable(held,at0905,CAIRO,day),true,'delivered when the window opens');
 assert.equal(heldAutomatedRowDeliverable(held,at2305,CAIRO),true,'with no window set it goes straight away');
});

test('a row that is not due yet, and a manual send, are decided differently',()=>{
 const future={automated:true,scheduledAt:'2026-12-14T09:00:00Z'};
 assert.equal(heldAutomatedRowDeliverable(future,at0905,CAIRO),false,'not due yet');
 const manual={automated:false,scheduledAt:'2026-12-13T21:00:00Z'};
 assert.equal(heldAutomatedRowDeliverable(manual,at2305,CAIRO),true,'a manual send is the manager decision');
});

test('the pull query reads the club window from the club settings, defaulting to 09-21',()=>{
 const sql=quietHoursSql('o','s');
 assert.match(sql,/\{settings,whatsappQuietHours,start\}/);
 assert.match(sql,/\{settings,timezone\}/);
 assert.ok(sql.includes(', 0)'),'start defaults to 0');
 assert.ok(sql.includes(', 24)'),'end defaults to 24');
});
