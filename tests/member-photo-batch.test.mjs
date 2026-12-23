// 23 December 2026: six members meant six requests to /api/member-photo, the slowest 6,494 ms, and
// the members section waited on all of them. Every photo in a list is asked for in the same tick, so
// one request now answers the whole list.
import {test} from 'node:test';
import assert from 'node:assert/strict';

const calls = [];
globalThis.fetch = async (url) => {
  calls.push(String(url));
  const ids = new URL(String(url), 'https://x').searchParams.get('ids').split(',');
  const photos = Object.fromEntries(ids.map((id) => [id, 'data:image/webp;base64,AAAA']));
  return {ok: true, json: async () => ({photos})};
};

const {memberPhotoBatched, clearMemberPhotoBatch} = await import('../app/lib/member-photo-batch.ts');

test('six photos in one tick are one request, and each member gets its own', async () => {
  clearMemberPhotoBatch();
  calls.length = 0;
  const ids = ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'];
  const values = await Promise.all(ids.map((id) => memberPhotoBatched('tenant-a', id)));
  assert.equal(calls.length, 1, 'six members cost one request');
  assert.match(calls[0], /\/api\/member-photos\?owner=tenant-a&ids=/);
  assert.deepEqual(values, ids.map(() => 'data:image/webp;base64,AAAA'));
});

test('the same photo asked twice is answered from the batch, not a second request', async () => {
  clearMemberPhotoBatch();
  calls.length = 0;
  await memberPhotoBatched('tenant-a', 'm1');
  await memberPhotoBatched('tenant-a', 'm1');
  assert.equal(calls.length, 1);
});

test('a member with no photo resolves to nothing, so the caller keeps its fallback', async () => {
  clearMemberPhotoBatch();
  globalThis.fetch = async () => ({ok: true, json: async () => ({photos: {}})});
  assert.equal(await memberPhotoBatched('tenant-a', 'missing'), undefined);
});
