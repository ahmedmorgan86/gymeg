import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.')&&!/\.[a-z]+$/i.test(s))return n(s+'.ts',c);throw e;}}});

const {portalStatus}=await import('../app/lib/member-status.ts');
const {memberView}=await import('../app/lib/member-view.ts');
const {membershipIssue,outstanding}=await import('../app/lib/extensions.ts');
const {memberCredit}=await import('../app/lib/member-ledger.ts');
const {membershipPeriod}=await import('../app/lib/membership-periods.ts');
const {receptionPolicy}=await import('../app/lib/member-console.ts');
const {emptyState}=await import('../app/lib/domain.ts');

const route = readFileSync(new URL('../app/api/member-portal/route.ts', import.meta.url), 'utf8');
const narrow = readFileSync(new URL('../app/lib/member-status-read.ts', import.meta.url), 'utf8');

// The minute poll must read only what it answers. These tests hold the two rules that
// matter: the poll never calls the full-club read, and the narrow inputs produce exactly
// the six values the full view would have produced for the same club.

test('the poll answers from the narrow read, and falls back to the full view on any doubt', () => {
  const polls = [...route.matchAll(/if\(url\.searchParams\.get\('status'\)==='1'\)\{const light=await readMemberStatus\(/g)].length
    + [...route.matchAll(/if\(new URL\(request\.url\)\.searchParams\.get\('status'\)==='1'\)\{const light=await readMemberStatus\(/g)].length;
  assert.equal(polls, 2, 'both authenticated polling paths (member code, linked account) try the narrow read');
  assert.match(route, /if\(light\)\{/, 'a null answer falls through to the full view, it does not 500');
  const code = narrow.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /readMemberSpace|readMemberSlice|readMemberPortalSlice|consistently\(/, 'the narrow read never calls the full-club read');
  for (const doubt of [/if\(isFirestorePersistence\(\)\)return null/, /GYMOS_PRIVATE_MEMBER_CREDIT/, /occupancy\.status!=='ok'/, /classes==='irregular'/, /!settings\?\.timezone/]) {
    assert.match(narrow, doubt, 'a doubt keeps the full answer: ' + doubt);
  }
});

test('the narrow read pulls only the rows the six values need', () => {
  for (const sql of ["collection='members'", "collection='visits'", "collection='payments'", "collection='invoices'", "collection='plans'", "collection='classes'"]) {
    assert.match(narrow, new RegExp(sql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), 'reads ' + sql);
  }
  assert.match(narrow, /payload->>'member'=\$3/, 'payments, invoices and visits are filtered to the member');
  assert.match(narrow, /payload->>'day'<=\$4/, 'visits are limited to the period being counted');
  assert.match(narrow, /ORDER BY t\.ord DESC LIMIT 100/, 'only the last hundred messages cross');
  assert.match(narrow, /LIMIT 1/, 'only the next class crosses');
  assert.doesNotMatch(narrow, /SELECT payload FROM gymos\.gym_states WHERE user_id=\$1"/, 'the whole metadata blob is never selected');
  assert.match(narrow, /payload::jsonb->'settings'->>'timezone'/, 'settings arrive as the two keys the rules use');
});

/** What the narrow statements return for a club, assembled the way member-status-read does. */
function narrowInputs(state, memberId, branch, now) {
  const today = new Intl.DateTimeFormat('en-CA', {timeZone: state.settings.timezone, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(now));
  const member = state.members.find(m => m.id === memberId && m.branch === branch);
  const period = membershipPeriod(member, today);
  const visits = period
    ? state.visits.filter(v => v.member === memberId && v.branch === branch && v.day <= today && (v.periodId ? v.periodId === period.id : v.day >= period.start && v.day <= period.end))
    : [];
  const payments = state.payments.filter(p => p.member === memberId && p.branch === branch);
  const invoices = state.invoices.filter(i => i.member === memberId && i.branch === branch);
  const plans = state.plans.filter(p => p.branch === branch);
  const next = state.classes
    .filter(c => c.branch === branch && !c.demo && !c.cancelled && (c.members.includes(memberId) || (c.waitlist ?? []).includes(memberId)) && c.at >= now)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))[0] ?? null;
  const messages = (state.community?.messages ?? []).filter(m => m.branch === branch && m.member === memberId).slice(-100);
  const partial = {...state, members: [member], visits, payments, invoices, plans, classes: [], community: {messages: []}};
  const policy = receptionPolicy(partial);
  return {
    partial,
    status: portalStatus({
      seenAt: member.messagesSeenAt,
      messages,
      classes: next ? [next] : [],
      occupancyAsOf: now,
      occupancy: memberView(state, memberId, branch, now).occupancy,
      autoExitMinutes: policy.autoExitMinutes,
      membership: {
        issue: membershipIssue(partial, member, today),
        credit: memberCredit(partial, memberId, branch),
        outstanding: invoices.reduce((sum, i) => sum + outstanding(partial, i), 0),
        plan: plans.find(p => p.id === period?.plan && p.branch === branch)?.name ?? null,
      },
    }),
  };
}

function club() {
  const s = emptyState(), b = s.branches[0].id;
  s.settings.timezone = 'Africa/Cairo';
  s.settings.reception = {...s.settings.reception, autoExitMinutes: 120};
  s.members = [
    {id: 'm1', branch: b, name: 'Member One', phone: '0100', joined: '2026-01-01', expires: '2027-12-31', demo: false, archived: false, consent: true, card: 'AM-1', messagesSeenAt: '2026-03-15T09:00:00.000Z',
      membershipPeriods: [{id: 'p1', plan: 'plan1', start: '2026-03-01', end: '2026-03-31', visits: 8, quotaMode: 'visits'}]},
    {id: 'm2', branch: b, name: 'Member Two', phone: '0101', joined: '2026-01-01', expires: '2027-12-31', demo: false, archived: false, consent: true, card: 'AM-2'},
  ];
  s.plans = [{id: 'plan1', name: 'Monthly', days: 30, visits: 8, minor: 60000, branch: b, archived: false, quotaMode: 'visits'}];
  s.visits = [
    {id: 'v1', member: 'm1', branch: b, day: '2026-03-10', at: '2026-03-10T17:00:00.000Z'},
    {id: 'v2', member: 'm1', branch: b, day: '2026-03-15', at: '2026-03-15T10:00:00.000Z', periodId: 'p1'},
    {id: 'v3', member: 'm2', branch: b, day: '2026-03-15', at: '2026-03-15T10:30:00.000Z'},
  ];
  s.payments = [
    {id: 'pay1', member: 'm1', branch: b, minor: 60000, day: '2026-03-01', method: 'cash', voided: false, creditable: true},
    {id: 'pay2', member: 'm2', branch: b, minor: 10000, day: '2026-03-02', method: 'cash', voided: false, creditable: true},
  ];
  s.invoices = [
    {id: 'i1', member: 'm1', branch: b, total: 60000, due: '2026-03-05', allocations: [{payment: 'pay1', minor: 50000}], voided: false},
    {id: 'i2', member: 'm2', branch: b, total: 10000, due: '2026-03-05', allocations: [], voided: false},
  ];
  s.classes = [
    {id: 'c1', branch: b, title: 'Yoga', at: '2026-03-15T18:00:00.000Z', capacity: 10, members: ['m1'], demo: false, cancelled: false},
    {id: 'c2', branch: b, title: 'Spin', at: '2026-03-15T12:00:00.000Z', capacity: 10, members: ['m1'], demo: false, cancelled: false},
    {id: 'c3', branch: b, title: 'Cancelled', at: '2026-03-15T13:00:00.000Z', capacity: 10, members: ['m1'], demo: false, cancelled: true},
  ];
  s.community = {posts: [], messages: [
    {id: 'x1', branch: b, member: 'm1', side: 'staff', text: 'hello', at: '2026-03-15T08:00:00.000Z'},
    {id: 'x2', branch: b, member: 'm1', side: 'member', text: 'hi', at: '2026-03-15T08:30:00.000Z'},
    {id: 'x3', branch: b, member: 'm1', side: 'staff', text: 'new', at: '2026-03-15T09:30:00.000Z'},
    {id: 'x4', branch: b, member: 'm2', side: 'staff', text: 'other', at: '2026-03-15T09:45:00.000Z'},
  ]};
  return s;
}

test('the narrow inputs give exactly the six values the full view gives', () => {
  const s = club(), b = s.branches[0].id, now = '2026-03-15T11:00:00.000Z';
  const full = portalStatus(memberView(s, 'm1', b, now));
  const {status} = narrowInputs(s, 'm1', b, now);
  assert.deepEqual(status, full, 'same answer from the narrow read as from the full view');
  assert.equal(status.occupancy, 2, 'both open visits count');
  assert.equal(status.unread, 1, 'one staff message after seenAt');
  assert.equal(status.credit, 10000, 'credit is the unallocated part of the payment');
  assert.equal(status.outstanding, 10000, 'outstanding is the unpaid part of the invoice');
  assert.equal(status.plan, 'Monthly', 'the plan of the current period');
  assert.deepEqual(status.nextClass, {title: 'Spin', at: '2026-03-15T12:00:00.000Z'}, 'the soonest class that is not cancelled');
});

test('the same holds as the club changes under the member', () => {
  const b = club().branches[0].id;
  for (const [seen, quotaMode, planVisits, visits, invoiceTotal, alloc] of [
    ['2026-03-15T10:00:00.000Z', 'visits', 1, 2, 60000, 0],
    ['', 'sessions', 8, 3, 0, 0],
    ['2026-03-15T09:45:00.000Z', 'visits', 8, 0, 20000, 5000],
  ]) {
    const s = club();
    s.members[0].messagesSeenAt = seen || undefined;
    s.members[0].membershipPeriods[0].quotaMode = quotaMode;
    s.members[0].membershipPeriods[0].visits = planVisits;
    s.visits = Array.from({length: visits}, (_, i) => ({id: 'v' + i, member: 'm1', branch: b, day: '2026-03-1' + (i % 9), at: '2026-03-1' + (i % 9) + 'T10:00:00.000Z'}));
    s.invoices[0].total = invoiceTotal;
    s.invoices[0].allocations = alloc ? [{payment: 'pay1', minor: alloc}] : [];
    const now = '2026-03-15T11:00:00.000Z';
    assert.deepEqual(narrowInputs(s, 'm1', b, now).status, portalStatus(memberView(s, 'm1', b, now)), `${seen}|${quotaMode}|${planVisits}|${visits}|${invoiceTotal}|${alloc}`);
  }
});
