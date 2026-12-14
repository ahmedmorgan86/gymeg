import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {dbSize,DB_FREE_TIER_BYTES,DB_WARN_SHARE} from '../app/lib/db-size.ts';

test('a database well inside the free tier reports its share and stays quiet',()=>{
 const d=dbSize(82_507_443);
 assert.equal(d.limitBytes,DB_FREE_TIER_BYTES);
 assert.equal(d.usedPercent,15.7);
 assert.equal(d.warning,false);
});

test('the warning starts at the share it names, and the size never becomes the reason health fails',()=>{
 assert.equal(dbSize(Math.floor(DB_FREE_TIER_BYTES*DB_WARN_SHARE)-1).warning,false);
 assert.equal(dbSize(Math.ceil(DB_FREE_TIER_BYTES*DB_WARN_SHARE)).warning,true);
 assert.equal(dbSize(DB_FREE_TIER_BYTES*2).warning,true);
 const route=readFileSync(new URL('../app/api/health/route.ts',import.meta.url),'utf8');
 assert.match(route,/database: size/,'the size must ride along with the health payload');
 assert.doesNotMatch(route,/if \(!size\) throw/,'a size read must not be able to fail health');
});

test('a nonsense size reads as zero rather than NaN on the wire',()=>{
 for(const bad of [Number.NaN,Number.POSITIVE_INFINITY,-1,0]){
  const d=dbSize(bad);
  assert.equal(d.bytes,0); assert.equal(d.usedPercent,0); assert.equal(d.warning,false);
 }
});
