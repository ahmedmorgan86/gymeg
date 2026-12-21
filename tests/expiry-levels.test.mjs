import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SUBSCRIPTION_WARNING_DAYS,expiryLevel} from '../app/lib/licensing.ts';

// The three steps Ahmed asked for: seven days out, three days out, and the last day. Both the
// workspace banner and the /clubs subscription screen read them from here, so the steps cannot
// be one thing on one screen and another thing on the other.
test('the expiry steps are 7, 3 and 1 day, and nothing before seven',()=>{
 assert.equal(SUBSCRIPTION_WARNING_DAYS,7);
 assert.equal(expiryLevel(null),'calm');
 assert.equal(expiryLevel(30),'calm');
 assert.equal(expiryLevel(8),'calm');
 assert.equal(expiryLevel(7),'warning');
 assert.equal(expiryLevel(4),'warning');
 assert.equal(expiryLevel(3),'urgent');
 assert.equal(expiryLevel(2),'urgent');
 assert.equal(expiryLevel(1),'danger');
 assert.equal(expiryLevel(0),'danger');
});

test('the /clubs subscription screen carries the step and its own sentence, not a bare number',()=>{
 const source=readFileSync(new URL('../app/club-hub.tsx',import.meta.url),'utf8');
 assert.match(source,/expiryLevel\(left\)/);
 assert.match(source,/جدّد قبل ما يتقفل النادي/);
 assert.match(source,/آخر يوم — الحساب هيتقفل بكرة/);
 assert.match(source,/className=\{level==='calm'\?'':'expiry-'\+level\}/);
});

test('the workspace banner still reads the same three steps',()=>{
 const source=readFileSync(new URL('../app/subscription-state.tsx',import.meta.url),'utf8');
 assert.match(source,/const level=expiryLevel\(left\)/);
 assert.doesNotMatch(source,/left<=3\?'urgent'/);
});
