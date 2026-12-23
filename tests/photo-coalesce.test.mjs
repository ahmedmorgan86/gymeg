// 23 December 2026: four requests for the same member photo in one section open, slowest 6,494 ms.
// The route answers `private, max-age=300` with an ETag, so a warm cache asks once - but four
// components mounting together still send four, and each re-read the row and re-encoded the image.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coalescePhoto, clearPhotoCoalesce} from '../app/lib/photo-coalesce.ts';

const route = readFileSync(new URL('../app/api/member-photo/route.ts', import.meta.url), 'utf8');

test('concurrent requests for one photo do the work once', async () => {
  clearPhotoCoalesce();
  let loads = 0;
  const load = async () => {
    loads += 1;
    await new Promise((r) => setTimeout(r, 20));
    return {data: new Uint8Array([1, 2, 3]), type: 'image/webp'};
  };
  const results = await Promise.all([1, 2, 3, 4].map(() => coalescePhoto('club|sample', load)));
  assert.equal(loads, 1, 'four requests, one load');
  for (const r of results) assert.deepEqual(Array.from(r.data), [1, 2, 3], 'every caller gets the same bytes');
});

test('a failed load is not kept, and a later request tries again', async () => {
  clearPhotoCoalesce();
  let attempts = 0;
  await assert.rejects(coalescePhoto('club|broken', async () => {
    attempts += 1;
    throw new Error('unavailable');
  }));
  const ok = await coalescePhoto('club|broken', async () => {
    attempts += 1;
    return {data: new Uint8Array([9]), type: 'image/webp'};
  });
  assert.equal(attempts, 2, 'the failure was not cached');
  assert.deepEqual(Array.from(ok.data), [9]);
});

test('the photo route goes through the coalescer and keeps its cache headers', () => {
  assert.match(route, /coalescePhoto\(ctx\.owner\+'\|'\+id/, 'the route coalesces per club and member');
  assert.match(route, /cachedBinary\(request,served\.data,served\.type\)/, 'the response is still the cached binary');
  assert.ok(!/no-store/.test(route), 'nothing turned caching off');
});
