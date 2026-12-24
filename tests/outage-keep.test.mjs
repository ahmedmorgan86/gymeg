import {test} from 'node:test';
import assert from 'node:assert/strict';
import {keptVisit,appendKept,queueKey,OUTBOX_CAP,keepCopy} from '../app/lib/outage-keep.ts';

const scan={type:'visit.scan',branch:'b1',code:' ab-12 ',at:'2026-12-15T01:00:00.000Z',generation:'v7',offsetMs:4200};

test('a kept scan becomes an ordinary visit.offline outbox item with the scan time', () => {
  const item=keptVisit(scan,'id-1');
  assert.equal(item.id,'id-1');
  assert.equal(item.operation.type,'visit.offline');
  assert.equal(item.operation.branch,'b1');
  assert.equal(item.operation.code,'AB-12','the card code is normalised the way the domain expects');
  assert.equal(item.operation.at,'2026-12-15T01:00:00.000Z');
  assert.equal(item.operation.generation,'v7');
  assert.equal(item.origin,'outage');
  assert.equal(item.provisional,true);
  assert.equal(item.offsetMs,4200);
});

test('a kept visit.add carries the member id, not a code', () => {
  const item=keptVisit({type:'visit.add',branch:'b1',member:'m-9',at:scan.at},'id-2');
  assert.equal(item.operation.member,'m-9');
  assert.equal(item.operation.code,undefined,'a member with no card must still replay');
});

test('the store key separates two users of one club on one device', () => {
  const a=queueKey({user:{id:'u1'},owner:'club',role:'owner'});
  const b=queueKey({user:{id:'u2'},owner:'club',role:'manager'});
  assert.equal(a,'queue:u1|club|owner');
  assert.notEqual(a,b);
});

test('the cap refuses honestly instead of dropping or claiming success', () => {
  const full=Array.from({length:OUTBOX_CAP},(_,i)=>keptVisit(scan,'id-'+i));
  const refused=appendKept(full,keptVisit(scan,'one-too-many'));
  assert.equal(refused.full,true);
  assert.equal(refused.queue.length,OUTBOX_CAP,'nothing is dropped and nothing is added');
  const room=appendKept(full.slice(0,OUTBOX_CAP-1),keptVisit(scan,'fits'));
  assert.equal(room.full,false);
  assert.equal(room.queue.length,OUTBOX_CAP);
});

test('the copy never says saved, in either language', () => {
  for(const ar of [false,true]){
    const copy=keepCopy(ar);
    assert.match(copy.kept,/لم يُسجّل بعد|Not recorded yet/);
    assert.match(copy.full,/امتلأت|full/);
    assert.match(copy.waiting,/مش متاحة|unavailable/);
    assert.doesNotMatch(copy.kept,/تم الحفظ|saved/);
    assert.doesNotMatch(copy.full,/تم الحفظ|saved/);
  }
});
