import test from 'node:test';
import assert from 'node:assert/strict';
import {EgressAccumulator} from '../app/lib/egress-counter.ts';

// The table is written one row a minute per club and route, so the arithmetic that decides
// what a row means is worth testing on its own: a wrong bucket makes the whole diagnosis
// wrong, and a wrong cap turns a meter into a memory leak.

test('requests in the same minute become one row with the bytes added up', () => {
  const acc = new EgressAccumulator();
  acc.add('club-a', 'member-revision', 300, 960_000);
  acc.add('club-a', 'member-revision', 500, 990_000);
  acc.add('club-a', 'member-revision', 200, 1_019_999);
  const rows = acc.take(1_020_000);
  assert.equal(rows.length, 1);
  // 15 December: a row also carries the client build and what woke it, both defaulting to
  // unknown when the caller does not say, so a row is only ever one minute of one route.
  assert.deepEqual(rows[0], {owner: 'club-a', route: 'member-revision', bucket: 960_000, requests: 3, bytes: 1000, build: 'unknown', trigger: 'unknown'});
});

test('a minute that is still running is not written yet', () => {
  const acc = new EgressAccumulator();
  acc.add('club-a', 'member-status', 6_769, 1_000_000);
  assert.deepEqual(acc.take(1_010_000), [], 'the current minute is still collecting');
  assert.equal(acc.size, 1);
  assert.equal(acc.take(1_065_000).length, 1, 'the next minute writes it');
  assert.equal(acc.size, 0, 'and forgets it');
});

test('different clubs, routes and minutes never share a row', () => {
  const acc = new EgressAccumulator();
  acc.add('club-a', 'member-revision', 100, 1_000_000);
  acc.add('club-b', 'member-revision', 200, 1_000_000);
  acc.add('club-a', 'member-status', 300, 1_000_000);
  acc.add('club-a', 'member-revision', 400, 1_070_000);
  const rows = acc.take(1_080_000);
  assert.equal(rows.length, 4);
});

test('a runaway process stops at the cap instead of growing without one', () => {
  const acc = new EgressAccumulator();
  for (let i = 0; i < 900; i += 1) acc.add('club-' + i, 'route', 10, 1_000_000);
  assert.equal(acc.size, 500);
});

test('a missing club or route is ignored, and negative bytes never count backwards', () => {
  const acc = new EgressAccumulator();
  acc.add('', 'route', 100, 1_000_000);
  acc.add('club-a', '', 100, 1_000_000);
  acc.add('club-a', 'route', -50, 1_000_000);
  const rows = acc.take(1_060_000);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].bytes, 0);
});
