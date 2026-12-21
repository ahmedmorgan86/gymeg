import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// The default tracks are served from disk first, and the storage bucket is only a fallback. These
// tests run the real route against a temporary directory, so they prove the local read, the range
// contract and the answer for a file that is not there - not just that the code exists.

const dir = mkdtempSync(join(tmpdir(), 'gymeg-music-'));
const file = 'gymeg-training-01-bc0f30f8d7.mp3';
const bytes = Buffer.alloc(2048);
for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 251;
writeFileSync(join(dir, file), bytes);
process.env.GYMEG_MUSIC_DIR = dir;

const route = await import('../app/music/defaults/[file]/route.ts');
const params = (name) => ({params: Promise.resolve({file: name})});
const realFetch = globalThis.fetch;

test('a track that is on disk is served from disk, with its real length', async () => {
  let called = false;
  globalThis.fetch = async () => { called = true; return new Response('no', {status: 404}); };
  try {
    const response = await route.GET(new Request(`https://gymeg.com/music/defaults/${file}`), params(file));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'audio/mpeg');
    assert.equal(response.headers.get('content-length'), String(bytes.length));
    assert.equal(response.headers.get('accept-ranges'), 'bytes');
    assert.equal(called, false, 'the bucket must not be asked when the file is on disk');
    const body = Buffer.from(await response.arrayBuffer());
    assert.equal(body.length, bytes.length);
    assert.ok(body.equals(bytes), 'the bytes served are the bytes on disk');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a range on a local track is a real 206 with the range and the length', async () => {
  globalThis.fetch = async () => { throw new Error('the bucket must not be asked'); };
  try {
    const response = await route.GET(
      new Request(`https://gymeg.com/music/defaults/${file}`, {headers: {range: 'bytes=100-199'}}),
      params(file),
    );
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('content-range'), `bytes 100-199/${bytes.length}`);
    assert.equal(response.headers.get('content-length'), '100');
    const body = Buffer.from(await response.arrayBuffer());
    assert.ok(body.equals(bytes.subarray(100, 200)), 'the range bytes are the right bytes');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a range past the end of a local track is a 416, not a 200', async () => {
  globalThis.fetch = async () => { throw new Error('the bucket must not be asked'); };
  try {
    const response = await route.GET(
      new Request(`https://gymeg.com/music/defaults/${file}`, {headers: {range: `bytes=${bytes.length + 10}-`}}),
      params(file),
    );
    assert.equal(response.status, 416);
    assert.equal(response.headers.get('content-range'), `bytes */${bytes.length}`);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('HEAD answers from disk with the size, without a body', async () => {
  globalThis.fetch = async () => { throw new Error('the bucket must not be asked'); };
  try {
    const response = await route.HEAD(new Request(`https://gymeg.com/music/defaults/${file}`), params(file));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-length'), String(bytes.length));
    assert.equal(await response.text(), '');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a file that is not on disk and not in the bucket is a clear 404', async () => {
  globalThis.fetch = async () => new Response(null, {status: 404});
  try {
    const response = await route.GET(new Request('https://gymeg.com/music/defaults/gymeg-training-99-missing.mp3'), params('gymeg-training-99-missing.mp3'));
    assert.equal(response.status, 404);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    const head = await route.HEAD(new Request('https://gymeg.com/music/defaults/gymeg-training-99-missing.mp3'), params('gymeg-training-99-missing.mp3'));
    assert.equal(head.status, 404);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a file name that is not a track name is refused before any read', async () => {
  globalThis.fetch = async () => { throw new Error('must not be asked'); };
  try {
    const response = await route.GET(new Request('https://gymeg.com/music/defaults/..%2F..%2Fetc%2Fpasswd'), params('../../etc/passwd'));
    assert.equal(response.status, 404);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test.after(() => rmSync(dir, {recursive: true, force: true}));

// The route used to fall back to a Supabase storage bucket for a track that was not on disk. That
// bucket belongs to a retired project, so a missing track is now a plain 404 and nothing is fetched:
// a network round trip to say "not here" was a dependency with no reason to stay.
const missing = 'gymeg-training-99-0000000000.mp3';

test('a track that is not on disk is a 404 and nothing is fetched', async () => {
  let asked = 0;
  globalThis.fetch = async () => { asked += 1; throw new Error('nothing may be fetched'); };
  try {
    const response = await route.GET(new Request(`https://gymeg.com/music/defaults/${missing}`), params(missing));
    assert.equal(response.status, 404);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    assert.equal(asked, 0, 'no external request is made for a missing track');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('HEAD on a missing track is a 404 without fetching anything', async () => {
  let asked = 0;
  globalThis.fetch = async () => { asked += 1; throw new Error('nothing may be fetched'); };
  try {
    const response = await route.HEAD(new Request(`https://gymeg.com/music/defaults/${missing}`, {method: 'HEAD'}), params(missing));
    assert.equal(response.status, 404);
    assert.equal(asked, 0, 'no external request is made for a missing track');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a range past the end of a real track is a 416, not a 200', async () => {
  const file = 'gymeg-training-01-bc0f30f8d7.mp3';
  const response = await route.GET(new Request(`https://gymeg.com/music/defaults/${file}`, {headers: {range: 'bytes=99999999-'}}), params(file));
  assert.equal(response.status, 416);
});
