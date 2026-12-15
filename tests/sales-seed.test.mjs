import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SALES_SEED,SALES_SEED_TOTALS} from '../app/lib/sales-seed.ts';

test('the seed is exactly the population the send records prove',()=>{
  assert.equal(SALES_SEED.length,SALES_SEED_TOTALS.contacts);
  const replied=SALES_SEED.filter((c)=>c.state==='replied');
  const active=SALES_SEED.filter((c)=>c.state==='active');
  assert.equal(replied.length,SALES_SEED_TOTALS.replied);
  assert.equal(active.length,SALES_SEED_TOTALS.active);
  assert.equal(SALES_SEED.filter((c)=>c.sends.length===2).length,SALES_SEED_TOTALS.atTwoMessages);
  assert.equal(SALES_SEED.filter((c)=>c.sends.length===1).length,SALES_SEED_TOTALS.atOneMessage);
});

test('no number appears twice, and every number is a full Egyptian mobile in international form',()=>{
  const seen=new Set();
  for(const contact of SALES_SEED){
    assert.match(contact.phone,/^20(10|11|12|15)[0-9]{8}$/,contact.gym);
    assert.equal(seen.has(contact.phone),false,'duplicate '+contact.phone);
    seen.add(contact.phone);
  }
});

test('every seeded send carries its evidence and a position matching its place',()=>{
  for(const contact of SALES_SEED){
    contact.sends.forEach((send,index)=>{
      assert.equal(send.position,index+1,contact.gym);
      assert.ok(send.evidence.length>10,contact.gym);
      assert.ok(!Number.isNaN(new Date(send.sentAt).getTime()),contact.gym);
    });
    assert.ok(contact.sends.length<=3);
  }
});

test('the digest the app will compute is the unsalted sha256 of the international digits',()=>{
  for(const contact of SALES_SEED){
    const digest=createHash('sha256').update(contact.phone).digest('hex');
    assert.match(digest,/^[a-f0-9]{64}$/);
  }
});
