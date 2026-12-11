import {test} from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {RETENTION_DAYS,retentionPlan} from '../app/lib/retention-archive.ts';

// The retention window is a promise to the club, so it lives in one place and the
// archive plans must point at a real archive table for every table they touch.
test('every retained table has a stated window and its own archive table',()=>{
  for(const [table,days] of Object.entries(RETENTION_DAYS)){
    assert.ok(Number.isSafeInteger(days)&&days>=90,`${table} needs a real window`);
    const plan=retentionPlan(table);
    assert.match(plan.archive,/^gymos\.\w+_archive$/,`${table} must land in an archive table`);
    assert.notEqual(plan.hot,plan.archive,`${table} archive must be a separate table`);
    assert.ok(plan.dateColumn.length>0,`${table} needs a date column to age on`);
  }
});

test('the hot tables carrying the free-tier weight are the ones archived',()=>{
  assert.equal(retentionPlan('workspaceEvents').hot,'gymos.workspace_events');
  assert.equal(retentionPlan('whatsappMessages').hot,'gymos.whatsapp_messages');
  assert.equal(retentionPlan('visits').archive,'gymos.gym_entities_archive');
  assert.equal(retentionPlan('invoices').archive,'gymos.gym_entities_archive');
});

test('archiving never deletes without writing the row to the archive first',()=>{
  const source=readFileSync(new URL('../app/lib/retention-archive.ts',import.meta.url),'utf8');
  const deleteIndex=source.indexOf('DELETE FROM ${plan.hot}');
  assert.ok(deleteIndex>0,'the hot row is removed after it is copied');
  assert.ok(source.indexOf('INSERT INTO ${plan.archive}')<deleteIndex,'the archive insert comes first');
  assert.match(source,/if\(moved>0\)/,'the delete only runs for rows the archive accepted');
  assert.match(source,/restoreRows/,'a restore path exists');
});
