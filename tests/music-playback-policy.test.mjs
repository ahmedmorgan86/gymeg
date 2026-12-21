import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const proxy = readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
const room = readFileSync(new URL('../app/music-room.tsx', import.meta.url), 'utf8');

const mediaSrc = () => {
  const match = proxy.match(/"media-src ([^"]+)"/);
  assert.ok(match, 'the policy must declare media-src');
  return match[1];
};

// Neither the browser nor the server talks to the storage host any more: the tracks are read from
// the mounted directory and nothing else is fetched. So the policy allows our own origin only, and
// the route is not allowed to grow a bucket back.
test('the bundled music is served from our own origin, so media-src only needs self', () => {
  assert.doesNotMatch(config, /source:'\/music\//, 'no redirect hands the browser to the storage bucket');
  const route = readFileSync(new URL('../app/music/defaults/[file]/route.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(route, /object\/public\/gymeg-assets/, 'the route fetches nothing from the storage bucket');
  assert.doesNotMatch(route, /supabase\.co/, 'no Supabase host is named in the route');
  assert.deepEqual(mediaSrc().split(/\s+/), ["'self'", 'blob:', 'data:'], 'media-src allows our own origin and nothing else');
});

test('the player names why a track did not play instead of a generic line', () => {
  assert.match(room, /audio\.current\?\.error\?\.code/, 'the player must read the media error code');
  assert.match(room, /code===4\?/, 'a refused URL must be reported as such');
  assert.match(room, /code===3\?/, 'a damaged or unsupported file must be reported as such');
});
