import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the member app reserves room for the floating assistant above the bottom bar', () => {
  const css = read('app/member/member-design.css');
  // The bubble is a 52px control with a label above it, sitting just above a 92px bottom bar.
  const bubbleBottom = 92 + 6;
  const bubbleHeight = 52 + 8 + 30;
  const needed = bubbleBottom + bubbleHeight;
  const paddings = [...css.matchAll(/\.member-mobile-app\{[^}]*?padding:\s*\d+px\s+\d+px\s+(\d+)px/g)].map((m) => Number(m[1]));
  assert.ok(paddings.length >= 2, 'both the phone and the wide layout set a bottom padding');
  for (const value of paddings) assert.ok(value >= needed, `bottom padding ${value} clears the floating assistant (${needed})`);
});

test('an English member screen never prints an Arabic plan name', () => {
  const source = read('app/member/member-dashboard.tsx');
  assert.match(source, /const planLabel=\(plan:string\|null,ar:boolean\)/, 'the plan line goes through one helper');
  assert.match(source, /if\(ar\)return plan;/, 'Arabic keeps what the club typed');
  assert.match(source, /return \/\[A-Za-z\]\/\.test\(plan\)\?plan:'';/, 'English shows the name only when it has Latin letters');
  assert.match(source, /planLabel\(data\.membership\.plan,ar\)/, 'the term card uses it');
});
