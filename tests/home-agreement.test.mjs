import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {collectionsIn, MONEY_SCOPE} from '../app/lib/collections.ts';

// Two numbers on the console home disagreed with the screens they link to (24 Dec 2026).
// The cash card said the month's collections were 33,201 while the collections screen's own total
// for the same month said 34,201, and the "in the club now" card said 0 of 8 while the members
// screen said 12 active. Both were scope bugs: the home left demo receipts out of money the
// collections screen counts, and it counted active members in a narrower scope than the members
// screen. These tests pin the two choices so neither can drift back.

const state = {
  settings: {currency: 'EGP', timezone: 'Africa/Cairo'},
  branches: [{id: 'main', name: 'Main'}],
  members: [
    {id: 'm1', branch: 'main', demo: false, archived: false, name: 'Real'},
    {id: 'm2', branch: 'main', demo: true, archived: false, name: 'Demo'},
    {id: 'm3', branch: 'main', demo: false, archived: true, name: 'Archived'},
  ],
  payments: [
    {id: 'p1', branch: 'main', member: 'm1', day: '2026-12-10', minor: 440100, method: 'cash', voided: false, split: {membership: 440100, coaching: 0, advance: 0}},
    {id: 'p2', branch: 'main', member: 'm2', day: '2026-12-11', minor: 100000, method: 'cash', voided: false, split: {membership: 100000, coaching: 0, advance: 0}},
    {id: 'p3', branch: 'main', member: 'm3', day: '2026-12-12', minor: 50000, method: 'cash', voided: false, split: {membership: 50000, coaching: 0, advance: 0}},
    {id: 'p4', branch: 'main', member: 'm1', day: '2026-12-13', minor: 90000, method: 'cash', voided: true, split: {membership: 90000, coaching: 0, advance: 0}},
  ],
  shopSales: [{id: 's1', branch: 'main', member: 'm1', at: '2026-12-14T10:00:00Z', total: 2980000, method: 'cash', voided: false, lines: [], returns: []}],
};

// What the collections screen shows: every receipt it lists for the branch, voided ones dropped,
// shop sales minus returns, demo and archived members included because their receipts are listed.
const SCREEN_TOTAL = 440100 + 100000 + 50000 + 2980000;

test('the home month figure equals the total the collections screen lists', () => {
  const home = collectionsIn(state, (day) => day.startsWith('2026-12'), () => '2026-12-14', {...MONEY_SCOPE, demo: 'include', branch: 'main'});
  assert.equal(home.total, SCREEN_TOTAL, 'home total matches the collections screen');
  assert.equal(home.membership, 440100 + 100000 + 50000, 'membership line includes demo and archived receipts');
  assert.equal(home.shop, 2980000, 'shop line is the net shop sales');
});

test('leaving demo receipts out is what made the two screens disagree', () => {
  const narrow = collectionsIn(state, (day) => day.startsWith('2026-12'), () => '2026-12-14', {...MONEY_SCOPE, branch: 'main'});
  assert.equal(narrow.total, SCREEN_TOTAL - 100000, 'the demo receipt is the whole gap');
  assert.notEqual(narrow.total, SCREEN_TOTAL);
});

test('the home asks for the demo-inclusive scope, in the file that renders it', () => {
  const source = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  const calls = [...source.matchAll(/collectionsIn\(s,d=>d\.startsWith\(gx(?:Month|PrevMonth)\)[\s\S]{0,200}?branch\}\)/g)].map((m) => m[0]);
  assert.equal(calls.length, 2, 'the home computes this month and last month');
  for (const call of calls) assert.match(call, /demo:'include'/, `demo receipts are counted: ${call.slice(0, 60)}`);
});

test('the card denominator is the members screen count, demo in and archived out', () => {
  const board = readFileSync(new URL('../app/club-board.tsx', import.meta.url), 'utf8');
  assert.match(board, /branchMembers\(state, branch, \{demo: true, archived: false\}\)/, 'same scope as the members screen');
  assert.match(board, /membershipIssue\(state, m, today\) === null/, 'active means no membership issue, as the members screen defines it');
});

// One rule decides who sees money, and the screen and the server read it from the same place.
// A reception account without a money grant used to receive no invoices or payments and the home
// printed three confident zeros (dues, today's cash, the month) beside a collect button that the
// dues API answers with 403. The rule now lives in moneyVisible() and the console asks it.
test('money visibility is one function, used by the packet and by the home', () => {
  const packet = readFileSync(new URL('../app/lib/workspace-packet.ts', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../app/club-board.tsx', import.meta.url), 'utf8');
  const rule = readFileSync(new URL('../app/lib/money-visibility.ts', import.meta.url), 'utf8');
  assert.match(rule, /export function moneyVisible\(/, 'the rule is exported once, from its own module');
  assert.match(packet, /if\(!moneyVisible\('reception',grants\)\)\{state\.payments=\[\];state\.invoices=\[\];\}/, 'the packet strips by that rule');
  assert.match(home, /import \{moneyVisible\} from '\.\/lib\/money-visibility'/, 'the home imports the same function');
  assert.match(home, /moneyAllowed=packet\?moneyVisible\(packet\.role,/, 'the home asks it, it does not restate it');
  assert.match(home, /canSeeMoney=\{moneyAllowed\}/, 'the flag reaches the card');
  assert.match(board, /canSeeMoney \?/, 'the card branches on it');
  assert.match(board, /'Not available for your role'/, 'the card says why the figure is missing');
  const dues = board.slice(board.indexOf("t('مستحقات معلقة'"), board.indexOf("t('الحاضرون الآن'"));
  assert.ok(dues.includes('canSeeMoney'), 'the dues card knows the flag');
  assert.equal((dues.match(/onTask\?\.\('collect'\)/g) ?? []).length, 2, 'the collect button: one on the card, one on each dues row');
  assert.equal((dues.match(/canCollect &&/g) ?? []).length, 2, 'both follow the tab, not the figure');
  assert.match(dues, /canCollect && <button/, 'the collect button follows the tab, not the figure');
  const access = readFileSync(new URL('../app/lib/access.ts', import.meta.url), 'utf8');
  const route = readFileSync(new URL('../app/api/workspace/dues/route.ts', import.meta.url), 'utf8');
  assert.match(access, /export function duesTabVisible\(role:Role\)\{return role==='owner'\|\|role==='manager';\}/, 'one rule for who the dues tab serves');
  assert.match(route, /if\(!duesTabVisible\(ctx\.role\)\)/, 'the endpoint uses the same rule');
});

test('the phone tabs come from the rail, and the dues tab follows the role', () => {
  const home = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  assert.match(home, /const phoneTabs=\(/, 'the phone tabs are derived, not written twice');
  assert.match(home, /duesTabVisible\(packet!\.role\)\?'finance':'attendance'/, 'the dues screen is a tab only for the roles that can work it');
  assert.match(home, /\.map\(id=>nav\.find\(n=>n\.id===id\)\)/, 'every tab is a page the rail already carries');
  assert.ok(!home.includes("[['overview',t('الرئيسية','Home'),LayoutDashboard]"), 'the old hardcoded tab list is gone');
});
