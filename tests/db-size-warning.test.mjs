import {test} from 'node:test';import assert from 'node:assert/strict';
import {dbSize} from '../app/lib/db-size.ts';
// The size is reported for information and must not carry a warning: the 0.5 GB Supabase
// ceiling it used to measure itself against stopped existing when the database moved to
// the Oracle box on 2026-12-16. Disk space is what warns now (tests/disk-space.test.mjs).
test('the database size is a number, not a verdict',()=>{
  const d=dbSize(115_685_043);
  assert.equal(d.bytes,115_685_043);
  assert.deepEqual(Object.keys(d),['bytes']);
});
test('a nonsense value reports zero rather than NaN',()=>{
  for(const bad of [NaN,-1,Infinity,undefined]) assert.equal(dbSize(bad).bytes,0);
});
