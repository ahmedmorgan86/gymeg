import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readPacketSnapshot as readSpaceForPacket} from '../app/lib/packet-snapshot.ts';

// A packet is only trustworthy if every row in it, the revision it is stamped with and the owner
// version token were read at the same instant. The guard this replaces compared the revision before
// and after the rows, which proves no write landed mid-read but says nothing about which instant the
// rows came from: a revision read that is itself behind passes it. Measured on the live build,
// GET /api/workspace answered revision=453 holding 13 payments while the club was at 465 with 16.

const meta=()=>({_entityStorage:1,settings:{},members:[],payments:[]});

function snapshot(revision,ownerVersion){return{metadata:meta(),revision,rows:[],photoVersions:{},ownerVersion};}

// The pre-fix shape: separate reads that agree with each other but describe an older instant.
function legacyBackend(revision){
  return{
    meta:async()=>({metadata:meta(),revision}),
    entities:async()=>[],
    photoVersions:async()=>({}),
    revision:async()=>revision,
    count:async()=>0,
    supportsOpen:true,
  };
}

function snapshotBackend(snapshots,tokens){
  let n=0;
  return{
    packetSnapshot:async()=>snapshots[Math.min(n++,snapshots.length-1)],
    freshToken:async()=>tokens[Math.min(n-1,tokens.length-1)],
    calls:()=>n,
  };
}

// The rule this replaces, written out: meta, rows, then the same revision read again. When all three
// agree on an older instant it answers "consistent" and the packet ships.
async function oldGuard(be){const m=await be.meta();await be.entities();return await be.revision()===m.revision?m.revision:'full';}

test('a packet built on an older instant is never sent, even when its own revision read agrees with it',async()=>{
  assert.equal(await oldGuard(legacyBackend(453)),453,'the old rule ships the stale packet: this is the defect the test pins');

  const be=snapshotBackend([snapshot(453,'10')],[{revision:465,ownerVersion:'12'},{revision:465,ownerVersion:'12'}]);
  const after=await readSpaceForPacket(be,'o1',()=>[],async()=>({state:meta(),revision:465}),()=>meta());
  assert.equal(after.current.revision,465,'the stale snapshot is refused and the full read answers');
  assert.equal(be.calls(),2,'it rebuilt once before falling back');
  assert.equal(after.photoVersions,undefined,'the fallback carries no photo scan, as before');
});

test('a write that lands between the snapshot and the token rebuilds the packet once',async()=>{
  const be=snapshotBackend([snapshot(453,'10'),snapshot(454,'11')],[{revision:465,ownerVersion:'12'},{revision:454,ownerVersion:'11'}]);
  const out=await readSpaceForPacket(be,'o1',()=>[],async()=>{throw new Error('must not fall back')},()=>meta());
  assert.equal(out.current.revision,454,'the rebuilt snapshot is the one that ships');
  assert.equal(be.calls(),2);
});

test('a snapshot whose tokens still match is sent as-is, with no extra read of the collections',async()=>{
  const be=snapshotBackend([snapshot(465,'12')],[{revision:465,ownerVersion:'12'}]);
  const out=await readSpaceForPacket(be,'o1',()=>[],async()=>{throw new Error('must not fall back')},()=>meta());
  assert.equal(out.current.revision,465);
  assert.equal(be.calls(),1);
  assert.deepEqual(Object.keys(out).sort(),['current','photoVersions'],'the packet shape is unchanged');
  assert.deepEqual(Object.keys(out.current).sort(),['revision','state']);
});

test('a club without the owner-version table still guards on the revision alone',async()=>{
  const be=snapshotBackend([snapshot(465,null)],[{revision:465,ownerVersion:null}]);
  const out=await readSpaceForPacket(be,'o1',()=>[],async()=>{throw new Error('must not fall back')},()=>meta());
  assert.equal(out.current.revision,465);
});

test('a legacy layout (no entity storage) falls back to the full read instead of a partial packet',async()=>{
  const be=snapshotBackend([null],[{revision:465,ownerVersion:'12'}]);
  const out=await readSpaceForPacket(be,'o1',()=>[],async()=>({state:meta(),revision:465}),()=>meta());
  assert.equal(out.current.revision,465);
  assert.equal(be.calls(),1,'a null snapshot is not retried: there is nothing to rebuild');
});
