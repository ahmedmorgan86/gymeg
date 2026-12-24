import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {existsSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

/** Every source file under a directory, as repo-relative paths. */
function sourceFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== 'node_modules') out.push(...sourceFiles(path));
    } else if (/\.(ts|tsx)$/.test(name)) {
      out.push(path);
    }
  }
  return out;
}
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
test('money visibility is one rule, defined once, and it answers for the three roles', async () => {
  const packet = readFileSync(new URL('../app/lib/workspace-packet.ts', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  const board = readFileSync(new URL('../app/club-board.tsx', import.meta.url), 'utf8');

  // 1. Defined in exactly one place in the whole tree. The old check named a file, so moving the
  //    function made the test fail on a healthy tree - it was testing a location, not the rule.
  const definitions = [];
  for (const file of [...sourceFiles('app'), ...(existsSync('lib') ? sourceFiles('lib') : [])]) {
    if (/export function moneyVisible\(/.test(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))) definitions.push(file);
  }
  assert.deepEqual(definitions, ['app/lib/money-visibility.ts'], 'the rule is defined once');

  // 2. The packet still hands it on, so every server path that imported it from there is unchanged.
  assert.match(packet, /export \{MONEY_GRANTS, moneyVisible\}/, 'the packet re-exports the rule');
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
  // 24 December 2026: the desk that takes the money opens the tab. The product's own rule in
  // receptionPermitted() already granted invoice.pay to reception; the endpoint's 403 was the outlier.
  assert.match(access, /export function duesTabVisible\(role:Role,grants:string\[\]=\[\]\)\{return role==='owner'\|\|role==='manager'\|\|\(role==='reception'&&grants\.includes\('invoice\.pay'\)\);\}/, 'one rule for who the dues tab serves, grant included');
  assert.match(route, /duesTabVisible\(ctx\.role,grants\)/, 'the endpoint uses the same rule, with the caller grants');

  // 3. The rule's own answers: an owner sees money, reception without a grant does not, and
  //    reception holding invoice.pay does. Behaviour, not text.
  const {moneyVisible} = await import('../app/lib/money-visibility.ts');
  assert.equal(moneyVisible('owner'), true, 'an owner sees money');
  assert.equal(moneyVisible('reception'), false, 'reception without a grant does not');
  assert.equal(moneyVisible('reception', ['invoice.pay']), true, 'reception with invoice.pay does');
  assert.equal(moneyVisible('coach', ['invoice.pay']), false, 'a coach never does, grant or not');
});

test('the phone tabs come from the rail, and the dues tab follows the role', async () => {
  const home = readFileSync(new URL('../app/workspace.tsx', import.meta.url), 'utf8');
  assert.match(home, /const phoneTabs=\(/, 'the phone tabs are derived, not written twice');
  assert.match(home, /packet!==null&&duesTabVisible\(packet\.role,packet\.state\.settings\.receptionGrants\?\.\[packet\.user\.id\]\?\?\[\]\)\?'finance':'attendance'/, 'the dues screen is a tab only for the roles that can work it (grant included), and a packet that has not loaded cannot throw before the splash');
  const {duesTabVisible} = await import('../app/lib/access.ts');
  assert.equal(duesTabVisible('owner'), true, 'the owner works the dues screen');
  assert.equal(duesTabVisible('manager'), true, 'so does a manager');
  assert.equal(duesTabVisible('reception'), false, 'reception does not');
  assert.equal(duesTabVisible('coach'), false, 'and neither does a coach');
  assert.match(home, /\.map\(id=>nav\.find\(n=>n\.id===id\)\)/, 'every tab is a page the rail already carries');
  assert.ok(!home.includes("[['overview',t('الرئيسية','Home'),LayoutDashboard]"), 'the old hardcoded tab list is gone');
});
