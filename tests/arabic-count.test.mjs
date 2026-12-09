import test from 'node:test';
import assert from 'node:assert/strict';
import {arabicCount} from '../app/lib/arabic-count.ts';

const member={one:'عضو واحد',two:'عضوين',few:'أعضاء',many:'عضو'};

test('Arabic counts use the singular, the dual, the plural and back to the singular',()=>{
  assert.equal(arabicCount(1,member),'عضو واحد');
  assert.equal(arabicCount(2,member),'عضوين');
  assert.equal(arabicCount(3,member),'3 أعضاء');
  assert.equal(arabicCount(10,member),'10 أعضاء');
  assert.equal(arabicCount(11,member),'11 عضو');
  assert.equal(arabicCount(100,member),'100 عضو');
});

test('Arabic counts handle zero, negatives and non-finite input without throwing',()=>{
  assert.equal(arabicCount(0,member),'0 عضو');
  assert.equal(arabicCount(-2,member),'عضوين');
  assert.equal(arabicCount(Number.NaN,member),'0 عضو');
  assert.equal(arabicCount(2.7,member),'عضوين');
});
