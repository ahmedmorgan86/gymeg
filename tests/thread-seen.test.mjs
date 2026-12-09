import {test} from 'node:test';import assert from 'node:assert/strict';
import {threadSeenKey,parseThreadSeen,readThreadSeen,writeThreadSeen,latestMessageAt,seedThreadSeen,markThreadSeen,unreadCount} from '../app/lib/thread-seen.ts';

const memory=()=>{const map=new Map();return{map,getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,v)};};

test('a conversation opened by one staff member does not clear for another, or for another club',()=>{
 assert.notEqual(threadSeenKey('club-a','owner@x','main'),threadSeenKey('club-a','staff@x','main'));
 assert.notEqual(threadSeenKey('club-a','owner@x','main'),threadSeenKey('club-a','owner@x','smouha'));
 assert.notEqual(threadSeenKey('club-a','owner@x','main'),threadSeenKey('club-b','owner@x','main'));
});

test('a broken or hostile stored value falls back to no marks instead of throwing',()=>{
 assert.deepEqual(parseThreadSeen(null),{});
 assert.deepEqual(parseThreadSeen('not json'),{});
 assert.deepEqual(parseThreadSeen('[]'),{});
 assert.deepEqual(parseThreadSeen('"x"'),{});
 assert.deepEqual(parseThreadSeen('{"m1":"yesterday"}'),{});
 assert.deepEqual(parseThreadSeen('{"m1":"2026-12-09T10:00:00.000Z","m2":5}'),{m1:'2026-12-09T10:00:00.000Z'});
 const broken={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
 assert.deepEqual(readThreadSeen(broken,'k'),{});
 assert.doesNotThrow(()=>writeThreadSeen(broken,'k',{m1:'2026-12-09T10:00:00.000Z'}));
});

test('the first load treats what is already in a thread as seen, and keeps marks that exist',()=>{
 const seeded=seedThreadSeen({m1:'2026-12-09T09:00:00.000Z'},{m1:'2026-12-09T08:00:00.000Z',m2:'2026-12-09T07:00:00.000Z'});
 assert.equal(seeded.changed,true);
 assert.equal(seeded.seen.m1,'2026-12-09T09:00:00.000Z');
 assert.equal(seeded.seen.m2,'2026-12-09T07:00:00.000Z');
 assert.equal(seedThreadSeen(seeded.seen,{m1:'2026-12-09T11:00:00.000Z'}).changed,false);
});

test('opening a thread moves the mark forward and never back',()=>{
 const once=markThreadSeen({},'m1','2026-12-09T10:00:00.000Z');
 assert.equal(once.m1,'2026-12-09T10:00:00.000Z');
 const older=markThreadSeen(once,'m1','2026-12-09T09:00:00.000Z');
 assert.equal(older,once);
 const newer=markThreadSeen(once,'m1','2026-12-09T12:00:00.000Z');
 assert.equal(newer.m1,'2026-12-09T12:00:00.000Z');
});

test('only incoming messages after the mark are unread, and club replies never are',()=>{
 const messages=[
  {member:'m1',side:'member',at:'2026-12-09T09:00:00.000Z'},
  {member:'m1',side:'staff',at:'2026-12-09T09:30:00.000Z'},
  {member:'m1',side:'member',at:'2026-12-09T10:00:00.000Z'},
  {member:'m1',side:'member',at:'2026-12-09T11:00:00.000Z'},
  {member:'m2',side:'member',at:'2026-12-09T11:30:00.000Z'},
 ];
 assert.equal(unreadCount(messages,'m1','2026-12-09T09:00:00.000Z'),2);
 assert.equal(unreadCount(messages,'m1','2026-12-09T10:00:00.000Z'),1);
 assert.equal(unreadCount(messages,'m1','2026-12-09T11:00:00.000Z'),0);
 assert.equal(unreadCount(messages,'m2','2026-12-09T11:00:00.000Z'),1);
 assert.equal(unreadCount(messages,'m1',undefined),0);
});

test('a thread never opened stays quiet instead of counting its whole history',()=>{
 const messages=[{member:'m1',side:'member',at:'2026-11-01T09:00:00.000Z'},{member:'m1',side:'member',at:'2026-12-09T10:00:00.000Z'}];
 assert.equal(unreadCount(messages,'m1',undefined),0);
 const seeded=seedThreadSeen({},latestMessageAt(messages));
 assert.equal(seeded.seen.m1,'2026-12-09T10:00:00.000Z');
 assert.equal(unreadCount(messages,'m1',seeded.seen.m1),0);
 assert.equal(unreadCount([...messages,{member:'m1',side:'member',at:'2026-12-09T12:00:00.000Z'}],'m1',seeded.seen.m1),1);
});

test('marks round-trip through storage and survive a reload',()=>{
 const store=memory(),key=threadSeenKey('club-a','owner@x','main');
 writeThreadSeen(store,key,{m1:'2026-12-09T10:00:00.000Z'});
 assert.deepEqual(readThreadSeen(store,key),{m1:'2026-12-09T10:00:00.000Z'});
 assert.deepEqual(readThreadSeen(store,threadSeenKey('club-a','staff@x','main')),{});
});
