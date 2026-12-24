// 24 December 2026: on the live board at 390 the reception account still saw "تسجيل حضور سريع"
// and "إضافة عضو جديد" after a fix that gated them on canEdit — because reception renders
// DailyHome, and DailyHome never passed the props, so ClubBoard's defaults (true) won. The same
// pass opens the dues tab to a reception account granted invoice.pay, which is the product's own
// rule in receptionPermitted(); the 403 in the dues route was the outlier.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the board reception actually renders carries the gates', () => {
  const home = read('app/daily-home.tsx');
  assert.match(home, /<ClubBoard[^>]*canCheckin=\{canEdit\}/, 'check-in follows the edit rule');
  assert.match(home, /<ClubBoard[^>]*canAdd=\{canEdit\}/, 'add member follows the edit rule');
  assert.match(home, /canSeeMoney=\{grants\.includes\('invoice\.pay'\)\}/, 'money only for the grant');
  assert.match(home, /canCollect=\{grants\.includes\('invoice\.pay'\)\}/, 'collecting only for the grant');
  // The screen reception reaches is DailyHome, not Overview: pin the routing that made the old
  // fix land on a screen reception never renders.
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /page==="overview"\?<>\{packet\.role==="reception"\?<DailyHome/, 'reception is routed to DailyHome');
  const board = read('app/club-board.tsx');
  assert.match(board, /canCheckin = true,/, 'the default is still true, so a missing prop is a dead button');
});

test('a reception account granted invoice.pay opens and collects dues', () => {
  const access = read('app/lib/access.ts');
  assert.match(access, /export function duesTabVisible\(role:Role,grants:string\[\]=\[\]\)\{return role==='owner'\|\|role==='manager'\|\|\(role==='reception'&&grants\.includes\('invoice\.pay'\)\);\}/);
  const route = read('app/api/workspace/dues/route.ts');
  assert.match(route, /const grants=meta\.state\.settings\.receptionGrants\?\.\[ctx\.user\.userId\]\?\?\[\];/, 'the route reads the caller grants, not the role alone');
  assert.match(route, /duesTabVisible\(ctx\.role,grants\)/, 'and asks the same rule the tab does');
  assert.doesNotMatch(route, /duesTabVisible\(ctx\.role\)/, 'the role-only check is gone');
  const workspace = read('app/workspace.tsx');
  // #1310 replaced this hand-written pair with the shared predicate, because the page offered two
  // grants while the API accepted eleven. The rule is unchanged - invoice.pay still opens the page -
  // so the assertion follows the rule, not the pair. Pinning the pair would restore the duplicate
  // list that reception-gate-parity exists to keep out.
  assert.match(workspace, /operationsPageVisible\('reception',packet\.state\.settings\.receptionGrants\?\.\[packet\.user\.id\]\?\?\[\]\)/, 'canOpenPage asks the shared predicate');
  assert.match(access, /OPERATIONS_GRANTS=\[[^\]]*'invoice\.pay'/, 'and invoice.pay is one of the grants that opens it');
  assert.match(workspace, /duesTabVisible\(packet\.role,packet\.state\.settings\.receptionGrants/, 'the collect button follows the same grants');
});
