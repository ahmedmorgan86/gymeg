import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {signedPercent,pageRange} from '../app/lib/number-text.ts';

const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('a signed change carries its sign in front, so RTL text cannot put it last',()=>{
  assert.equal(signedPercent(8),'+8%');
  assert.equal(signedPercent(-5),'-5%');
  assert.equal(signedPercent(0),'0%');
  assert.equal(signedPercent(7.6),'+8%');
});

test('the members page range counts up from one, never backwards',()=>{
  assert.deepEqual(pageRange(1,25,358),{from:1,to:25});
  assert.deepEqual(pageRange(2,25,358),{from:26,to:50});
  assert.deepEqual(pageRange(15,25,358),{from:351,to:358});
  assert.deepEqual(pageRange(99,25,358),{from:351,to:358});
  assert.deepEqual(pageRange(1,25,0),{from:0,to:0});
});

test('both numbers are isolated for bidi and come from one helper',()=>{
  const page=read('app/workspace.tsx');
  const console_=read('app/member-console.tsx');
  assert.match(page,/signedPercent\(/,'the trend uses the shared sign helper');
  assert.doesNotMatch(page,/Math\.abs\(Math\.round\(\(weekVisits-prevWeek\)/,'no second derivation of the trend percentage');
  assert.match(console_,/pageRange\(/,'the members footer uses the shared range helper');
  assert.match(console_,/<bdi dir="ltr">\{pageRange\(currentPage,30,rows\.length\)\.from\}–\{pageRange\(currentPage,30,rows\.length\)\.to\}<\/bdi>/,'the range is isolated so Arabic cannot flip it');
});
