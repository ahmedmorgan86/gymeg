import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {retentionPlan} from '../app/lib/retention-archive.ts';

// Age alone is not proof that a row can no longer change anything. These pin the
// two guards that keep a live quota or a live balance out of the archive, and
// that the number the club is shown is the number that will actually move.

const source=readFileSync(new URL('../app/lib/retention-archive.ts',import.meta.url),'utf8');

test('a visit inside a membership period that is still running stays live',()=>{
 const guard=retentionPlan('visits').guard??'';
 assert.match(guard,/membershipPeriods/,'the member periods are consulted');
 assert.match(guard,/per->>'end'>=/,'a period that has not ended yet holds the visit back');
 assert.match(guard,/\$3/,'today comes in as a parameter, not as the row date');
});

test('an invoice with money still owed stays live',()=>{
 const guard=retentionPlan('invoices').guard??'';
 assert.match(guard,/allocations/,'the allocations are summed');
 assert.match(guard,/collection='payments'/,'only payments that are still live count as settled');
 assert.match(guard,/collection='classes'/,'the charge behind a class stays live so cancelling can still void it');
 assert.match(guard,/charges/);
});

test('the count the club is shown and the move itself use the same guard',()=>{
 assert.match(source,/scopeWhere\(plan,scope\)/,'one where clause builds both');
 const due=source.slice(source.indexOf('const due='),source.indexOf('const archived='));
 assert.match(due,/scopeWhere/,'the due count is guarded');
 const move=source.slice(source.indexOf('WITH moved AS'),source.indexOf('SELECT count(*)::int n FROM moved'));
 assert.match(move,/scopeWhere/,'the move is guarded');
 const del=source.slice(source.indexOf('DELETE FROM ${plan.hot}'),source.indexOf('DELETE FROM ${plan.hot}')+160);
 assert.match(del,/scopeWhere/,'the delete removes only what the archive accepted under the same guard');
});

test('tables without a guard are unaffected',()=>{
 assert.equal(retentionPlan('workspaceEvents').guard,undefined);
 assert.equal(retentionPlan('whatsappMessages').guard,undefined);
});
