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

// The storage API answers a missing object with HTTP 400 carrying `statusCode: 404` in the body. The
// route used to read the status line only, so a track that does not exist came back as a 503 and
// every client retried it forever. A missing track is a 404; anything else that fails stays a 503.
const missing = 'gymeg-training-99-0000000000.mp3';

test('a track the bucket answers 400 + statusCode 404 for is a 404, not a 503', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({statusCode: '404', error: 'not_found', message: 'Object not found'}), {
    status: 400,
    headers: {'content-type': 'application/json'},
  });
  try {
    const response = await route.GET(new Request(`https://gymeg.com/music/defaults/${missing}`), params(missing));
    assert.equal(response.status, 404, 'a missing track stops the client retrying');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a track the bucket refuses is still a 503, so a broken bucket never looks like a deleted track', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({statusCode: '403', error: 'unauthorized'}), {
    status: 400,
    headers: {'content-type': 'application/json'},
  });
  try {
    const response = await route.GET(new Request(`https://gymeg.com/music/defaults/${missing}`), params(missing));
    assert.equal(response.status, 503);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('HEAD on a missing track is a 404 too, by reading the body a HEAD cannot carry', async () => {
  const seen = [];
  globalThis.fetch = async (_url, init = {}) => {
    seen.push(init.method ?? 'GET');
    if ((init.method ?? 'GET') === 'HEAD') return new Response(null, {status: 400});
    return new Response(JSON.stringify({statusCode: 404, error: 'not_found'}), {status: 400, headers: {'content-type': 'application/json'}});
  };
  try {
    const response = await route.HEAD(new Request(`https://gymeg.com/music/defaults/${missing}`, {method: 'HEAD'}), params(missing));
    assert.equal(response.status, 404);
    assert.deepEqual(seen, ['HEAD', 'GET'], 'the ranged GET is what reads the reason');
  } finally {
    globalThis.fetch = realFetch;
  }
});
