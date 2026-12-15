import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decideNextSends,cairoDay,cairoHour,nextWindowStart,seedMismatches,copyForPosition} from '../app/lib/sales-cadence.ts';

const contact=(id,extra={})=>({id,gymName:id,phone:'201000000000',state:'active',seededPositions:1,...extra});
const send=(contactId,position,at,extra={})=>({contactId,position,sentAt:at,createdAt:at,outboxId:'o'+position,outboxStatus:'sent',...extra});
const settings={enabled:true,dailyCap:20};

test('nothing is due while the desk is switched off',()=>{
  const due=decideNextSends({contacts:[contact('a')],sends:[send('a',1,'2026-12-07T11:29:00Z')],settings:{enabled:false,dailyCap:20},now:'2026-12-15T08:05:00Z'});
  assert.equal(due.length,0);
});

test('a gym messaged yesterday is not due until 20 hours have passed',()=>{
  const contacts=[contact('a')];
  const sends=[send('a',1,'2026-12-14T08:00:00Z')];
  assert.equal(decideNextSends({contacts,sends,settings,now:'2026-12-14T20:00:00Z'}).length,0);
  assert.equal(decideNextSends({contacts,sends,settings,now:'2026-12-15T08:00:00Z'}).length,1);
});

test('never two messages to the same gym on one Cairo day',()=>{
  const contacts=[contact('a')];
  const sends=[send('a',1,'2026-12-15T08:05:00Z')];
  // 22 hours later is the next Cairo day, so it is allowed; the same day never is.
  assert.equal(decideNextSends({contacts,sends,settings,now:'2026-12-15T14:00:00Z'}).length,0);
  assert.equal(decideNextSends({contacts,sends,settings,now:'2026-12-16T06:10:00Z'}).length,1);
});

test('a contact at two messages gets position 3 and its final wording; at three it gets nothing',()=>{
  const contacts=[contact('a',{seededPositions:2})];
  const two=[send('a',1,'2026-12-07T11:29:00Z'),send('a',2,'2026-12-08T16:47:00Z')];
  const due=decideNextSends({contacts,sends:two,settings,now:'2026-12-15T08:05:00Z'});
  assert.equal(due.length,1);
  assert.equal(due[0].position,3);
  assert.equal(due[0].kind,'final');
  assert.match(due[0].text,/آخر رسالة/);
  const three=[...two,send('a',3,'2026-12-15T08:00:00Z')];
  assert.equal(decideNextSends({contacts,sends:three,settings,now:'2026-12-20T08:05:00Z'}).length,0);
});

test('a reply, a STOP, a decline and a sign-up all stop the cadence',()=>{
  const sends=[send('a',1,'2026-12-07T11:29:00Z')];
  for(const state of ['replied','stopped','declined','signed_up']){
    const due=decideNextSends({contacts:[contact('a',{state})],sends,settings,now:'2026-12-15T08:05:00Z'});
    assert.equal(due.length,0,state);
  }
});

test('the daily cap counts across the scope, not per run',()=>{
  const contacts=Array.from({length:5},(_,i)=>contact('c'+i));
  const sends=Array.from({length:4},(_,i)=>send('old'+i,1,'2026-12-15T08:00:00Z'));
  const due=decideNextSends({contacts,sends,settings:{enabled:true,dailyCap:5},now:'2026-12-15T08:30:00Z'});
  assert.equal(due.length,1,'four already scheduled today leave one slot of five');
});

test('outside the window the send is scheduled for the next 10:00 Cairo',()=>{
  const due=decideNextSends({contacts:[contact('a')],sends:[send('a',1,'2026-12-07T11:29:00Z')],settings,now:'2026-12-15T02:00:00Z'});
  assert.equal(due.length,1);
  assert.equal(cairoDay(due[0].scheduledAt),'2026-12-15');
  assert.equal(cairoHour(due[0].scheduledAt),10);
  // 03:00 Cairo is 01:00Z in winter (UTC+2)
  assert.equal(due[0].scheduledAt,'2026-12-15T08:00:00.000Z');
});

test('the Cairo window holds on both sides of the daylight-saving change',()=>{
  // Egypt leaves DST on 30 October 2026; on both dates 10:00 Cairo must schedule correctly.
  const before=nextWindowStart('2026-10-15T02:00:00Z'); // summer, UTC+3
  assert.equal(cairoHour(before),10);
  assert.equal(before.toISOString(),'2026-10-15T07:00:00.000Z');
  const after=nextWindowStart('2026-11-15T02:00:00Z'); // winter, UTC+2
  assert.equal(cairoHour(after),10);
  assert.equal(after.toISOString(),'2026-11-15T08:00:00.000Z');
});

test('inside the window the send goes now',()=>{
  const now='2026-12-15T10:30:00Z'; // 12:30 Cairo
  const due=decideNextSends({contacts:[contact('a')],sends:[send('a',1,'2026-12-07T11:29:00Z')],settings,now});
  assert.equal(due[0].scheduledAt,new Date(now).toISOString());
});

test('the wording carries the signup link, and the first message never does',()=>{
  assert.match(copyForPosition(2).text,/gymeg\.com\/sign-in\?register=1/);
  assert.match(copyForPosition(3).text,/gymeg\.com\/sign-in\?register=1/);
  assert.doesNotMatch(copyForPosition(2).text,/تقييم/);
});

test('the seed assertion names a contact whose seeded rows disagree with its evidence',()=>{
  const contacts=[contact('a',{seededPositions:2}),contact('b',{seededPositions:1})];
  const sends=[send('a',1,'2026-12-07T11:29:00Z'),send('b',1,'2026-12-08T17:14:00Z')];
  assert.deepEqual(seedMismatches({contacts,sends}),['a']);
});
