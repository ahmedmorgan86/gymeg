// 24 December 2026: the API accepted invoice.pay for reception and the screen still refused the
// page, so the desk saw a collect button that led nowhere. A button must be gated by the same
// question the API asks; the difference between the two is what creates a button that promises.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const access = read('app/lib/access.ts');

test('the operations page opens on the same grants the API accepts there', () => {
  const list = [...((access.match(/OPERATIONS_GRANTS=\[([^\]]*)\]/) ?? [])[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(list.length >= 5, 'the list is read from the source: ' + list.join(','));
  const allowed = access.slice(access.indexOf('export function receptionPermitted'), access.indexOf('// A kept scan'));
  for (const grant of list) {
    assert.ok(allowed.includes("'" + grant + "'"), grant + ' is offered by the page but not accepted by receptionPermitted');
  }
});

test('canOpenPage asks the shared predicate, not its own list', () => {
  const workspace = read('app/workspace.tsx');
  assert.match(workspace, /operationsPageVisible\('reception',packet\.state\.settings\.receptionGrants\?\.\[packet\.user\.id\]\?\?\[\]\)/, 'the operations page follows the helper');
  assert.doesNotMatch(workspace, /some\(g=>g==='member\.freeze'\|\|g==='invoice\.pay'\)/, 'and no hand-written pair is left beside it');
});

test('the dues tab and its endpoint answer with one function', () => {
  const route = read('app/api/workspace/dues/route.ts');
  const ops = read('app/operations.tsx');
  assert.match(route, /duesTabVisible\(ctx\.role,grants\)/, 'the endpoint asks duesTabVisible');
  assert.match(ops, /duesTabVisible\(role,grants\)/, 'and so does every gate on the tab');
  assert.match(access, /role==='reception'&&grants\.includes\('invoice\.pay'\)/, 'which is where the reception grant is honoured');
});

test('the operation buttons use the same permission helper the workspace route uses', () => {
  const ops = read('app/operations.tsx');
  const route = read('app/api/workspace/route.ts');
  assert.match(ops, /permittedOp=\(type:string\)=>receptionPermitted\(role,type,grants\)/, 'the screen asks receptionPermitted');
  assert.match(route, /receptionPermitted\(ctx\.role,body\.operation\.type,/, 'and so does the route');
});
