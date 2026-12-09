import test from 'node:test';
import assert from 'node:assert/strict';
import {singleFlight,singleFlightReset} from '../app/lib/single-flight.ts';

// A fake gateway that counts how many checkouts it was asked to create.
function fakeGateway(){const g={created:0,async create(){g.created++;await new Promise(r=>setTimeout(r,20));return {reference:'REF-'+g.created};}};return g;}

test('two simultaneous taps create one checkout and both get the same reference',async()=>{
  singleFlightReset();const g=fakeGateway();
  const [a,b]=await Promise.all([singleFlight('o|m|plan|paymob',20000,()=>g.create()),singleFlight('o|m|plan|paymob',20000,()=>g.create())]);
  assert.equal(g.created,1);assert.deepEqual(a,b);
});
test('a tap right after the first finished replays the first result',async()=>{
  singleFlightReset();const g=fakeGateway();
  const a=await singleFlight('k',20000,()=>g.create());const b=await singleFlight('k',20000,()=>g.create());
  assert.equal(g.created,1);assert.deepEqual(a,b);
});
test('a different plan or provider is a different checkout',async()=>{
  singleFlightReset();const g=fakeGateway();
  await Promise.all([singleFlight('o|m|basic|paymob',20000,()=>g.create()),singleFlight('o|m|pro|paymob',20000,()=>g.create()),singleFlight('o|m|basic|fawry',20000,()=>g.create())]);
  assert.equal(g.created,3);
});
test('after the window passes, a new tap makes a new checkout',async()=>{
  singleFlightReset();const g=fakeGateway();let t=1000;const now=()=>t;
  await singleFlight('k',20000,()=>g.create(),()=>true,now);t+=20001;await singleFlight('k',20000,()=>g.create(),()=>true,now);
  assert.equal(g.created,2);
});
test('a failed run is not remembered, so a retry goes through',async()=>{
  singleFlightReset();let n=0;
  await assert.rejects(singleFlight('k',20000,async()=>{n++;throw new Error('gateway down');}));
  const ok=await singleFlight('k',20000,async()=>{n++;return 'ok';});
  assert.equal(n,2);assert.equal(ok,'ok');
});
test('a result the caller says not to keep is not replayed (register failure)',async()=>{
  singleFlightReset();let n=0;
  await singleFlight('r',15000,async()=>{n++;return {status:503};},v=>v.status===200);
  await singleFlight('r',15000,async()=>{n++;return {status:200};},v=>v.status===200);
  assert.equal(n,2);
});
