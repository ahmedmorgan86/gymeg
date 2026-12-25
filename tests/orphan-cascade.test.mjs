import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {emptyState,applyOperation} from '../app/lib/domain.ts';
import {pruneOrphanRecords} from '../app/lib/prune-orphans.ts';
import {validateBackup} from '../app/lib/backup.ts';
import {readFileSync} from 'node:fs';

// 25 December 2026: one deleted member left seven community messages behind, validateCommunity threw
// on them, and every write in that club answered 500 - 117 in twenty minutes. The community was the
// case that surfaced it. These tests hold the general rule: a row that names a member who is gone is
// dropped on the next write, with a warning, and the write succeeds.
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const op = (s, type, data = {}, at = '2026-12-22T10:00:00Z') => applyOperation(s, {type, branch: 'main', ...data}, at, 'QA manager', randomUUID);

function clubWithOneMember() {
  let s = emptyState();
  s = op(s, 'member.save', {name: 'Synthetic Member', joined: '2026-11-01', expires: '2027-12-31'}, '2026-11-15T10:00:00Z');
  s = op(s, 'payment.add', {id: s.members[0].id, minor: 500000, method: 'cash'}, '2026-11-15T10:00:00Z');
  return s;
}

/** The member disappears the way a script or a restore makes them disappear: not through an operation. */
const removeMemberDirectly = (s) => {
  const gone = s.members[0].id;
  s.members = s.members.filter((m) => m.id !== gone);
  return gone;
};

test('a club holding orphans still restores instead of throwing', () => {
  // The restore path is where the referential checks live: validateBackup used to throw for a row
  // whose member was missing, so a club's own export could fail to restore. It prunes first now.
  const s = clubWithOneMember();
  const gone = removeMemberDirectly(s);
  assert.equal(s.payments.length, 1, 'the orphan is there before the restore');
  const restored = validateBackup(JSON.parse(JSON.stringify(s)));
  assert.equal(restored.payments.filter((p) => p.member === gone).length, 0, 'the orphan payment is dropped');
  assert.equal(restored.members.length, 0, 'and the club keeps what it still has');
});

test('the full-state write prunes before it persists, and the hot path does not', () => {
  // The write that answers 500 is the full-state one in app/api/workspace/route.ts. The hot path
  // writes a slice that holds one member, so pruning there would drop every other member's rows -
  // it must stay out, and the differential test in hot-ops-differential.test.mjs holds that.
  const route = read('app/api/workspace/route.ts');
  assert.match(route, /pruneOrphanRecords\(state\);\s*\n\s*if\(!await persistSpace/, 'the route prunes the state it is about to persist');
  const hot = read('app/lib/hot-op-plans.ts');
  assert.doesNotMatch(hot, /pruneOrphanRecords/, 'the hot path never prunes a slice');
});

test('every collection that names a member is pruned in the same pass', () => {
  const s = clubWithOneMember();
  const id = s.members[0].id;
  for (const key of ['visits','pulse','invoices','followUps','guests','trainingAssignments','coaching','classes']) s[key] ??= [];
  s.visits.push({id: 'v1', branch: 'main', member: id, day: '2026-11-16', at: '2026-11-16T10:00:00Z'} );
  s.pulse.push({id: 'p1', branch: 'main', member: id, rule: 'renewal', value: 1, asOf: '2026-11-16', evidence: '2026-11-16', status: 'proposed', note: ''});
  s.invoices.push({id: 'i1', branch: 'main', member: id, total: 1000, allocations: [], voided: false, at: '2026-11-16T10:00:00Z'});
  s.followUps.push({id: 'f1', branch: 'main', member: id, pulse: 'p1', day: '2026-11-16', outcome: 'contacted', note: ''});
  s.guests.push({id: 'g1', branch: 'main', member: id, at: '2026-11-16T10:00:00Z'});
  s.trainingAssignments.push({id: 'a1', branch: 'main', member: id, program: 'prog-1'});
  s.coaching.push({id: 'c1', branch: 'main', member: id, at: '2026-11-16T10:00:00Z'});
  s.community = {posts: [], messages: [{id: 'm1', branch: 'main', member: id, side: 'member', actor: id, text: 'hello', at: '2026-11-16T10:00:00Z'}]};
  s.competitions = {results: [{id: 'r1', branch: 'main', event: 'e1', member: id, at: '2026-11-16T10:00:00Z'}]};
  s.classes.push({id: 'cl1', branch: 'main', at: '2026-11-16T10:00:00Z', name: 'Class', capacity: 5, members: [id], waitlist: [id], charges: [{member: id, invoice: 'i1'}]});

  removeMemberDirectly(s);
  const counts = pruneOrphanRecords(s);

  assert.equal(s.visits.length, 0, 'visits');
  assert.equal(s.payments.length, 0, 'payments');
  assert.equal(s.pulse.length, 0, 'pulse');
  assert.equal(s.invoices.length, 0, 'invoices');
  assert.equal(s.followUps.length, 0, 'followUps');
  assert.equal(s.guests.length, 0, 'guests');
  assert.equal(s.trainingAssignments.length, 0, 'trainingAssignments');
  assert.equal(s.coaching.length, 0, 'coaching');
  assert.equal(s.community.messages.length, 0, 'community messages');
  assert.equal(s.competitions.results.length, 0, 'competition results');
  assert.equal(s.classes[0].members.length + s.classes[0].waitlist.length, 0, 'class roster and waitlist');
  assert.equal(s.classes[0].charges.length, 0, 'class charges');
  for (const key of ['visits', 'payments', 'pulse', 'invoices', 'followUps', 'guests', 'coaching', 'trainingAssignments', 'community.messages', 'competitions.results', 'class.charges']) {
    assert.ok(counts[key] >= 1, `${key} is reported in the counts`);
  }
});

test('a shop sale to a walk-in is not an orphan, and money is never dropped for having no member', () => {
  let s = clubWithOneMember();
  s.shopSales = [{id: 's1', branch: 'main', at: '2026-11-16T10:00:00Z', member: null, lines: [], total: 100, method: 'cash'}];
  removeMemberDirectly(s);
  pruneOrphanRecords(s);
  assert.equal(s.shopSales.length, 1, 'a sale with no member stays');
});

test('nothing changes in a healthy club', () => {
  const s = clubWithOneMember();
  const before = JSON.stringify(s);
  const counts = pruneOrphanRecords(s);
  assert.deepEqual(counts, {}, 'no counts, no warnings');
  assert.equal(JSON.stringify(s), before, 'the state is untouched');
});
