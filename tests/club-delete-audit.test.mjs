import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Ahmed's decision (23 December 2026): a delete that leaves no row in commercial_audit is a delete
// nobody can account for. The audit write lives inside delete_club_state, so it cannot be skipped
// by whatever calls it - a script, a SQL session or the platform owner's club.delete.
const sql = readFileSync(new URL('../supabase/migrations/20261223130000_club_delete_audit.sql', import.meta.url), 'utf8');

test('the delete function writes the audit row itself', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION gymos\.delete_club_state/);
  assert.match(sql, /INSERT INTO gymos\.commercial_audit\(id,actor,tenant_id,action,details\)/);
  assert.match(sql, /'club\.deleted'/, 'the action is named');
  assert.match(sql, /jsonb_build_object\('storageKey',storage_key,'stateRowsRemoved',removed\)/, 'the row carries the key and what was removed');
});

test('the audit row is written after the delete is proven, never before', () => {
  const removedCheck = sql.indexOf('IF removed <> before_count');
  const auditWrite = sql.indexOf("INSERT INTO gymos.commercial_audit");
  assert.ok(removedCheck > 0 && auditWrite > removedCheck, 'a refused or partial delete must not be recorded as a deletion');
});

test('the actor comes from the session setting the audit policy compares against', () => {
  assert.match(sql, /current_setting\('app\.actor', true\)/);
});

test('the version row the trigger just bumped is removed with the club', () => {
  assert.match(sql, /DELETE FROM gymos\.gym_owner_version WHERE owner_id=storage_key/);
  const bumpNote = sql.toLowerCase().indexOf('the trigger on gym_states has just written a version row');
  const cleanup = sql.indexOf('DELETE FROM gymos.gym_owner_version');
  assert.ok(bumpNote > 0 && cleanup > bumpNote, 'the cleanup is explained where it happens');
});

test('the function stays narrow: one key, one owner, no widening of the grant', () => {
  assert.match(sql, /current_setting\('app\.gym_owner', true\) IS DISTINCT FROM storage_key/);
  assert.match(sql, /REVOKE ALL ON FUNCTION gymos\.delete_club_state\(text\) FROM PUBLIC,anon,authenticated/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION gymos\.delete_club_state\(text\) TO gymos_app/);
});
