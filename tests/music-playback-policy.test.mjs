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

// The browser no longer talks to the storage host: the route below fetches a track on the server
// and answers from our own origin, which is why a track can be cached for a year instead of being
// re-downloaded on every play. So the policy only has to allow our own origin for media.
test('the bundled music is served from our own origin, so media-src only needs self', () => {
  assert.doesNotMatch(config, /source:'\/music\//, 'no redirect hands the browser to the storage bucket');
  const route = readFileSync(new URL('../app/music/defaults/[file]/route.ts', import.meta.url), 'utf8');
  assert.match(route, /object\/public\/gymeg-assets\/music\/defaults/, 'the route fetches the track from the storage bucket server-side');
  assert.ok(mediaSrc().split(/\s+/).includes("'self'"), "media-src must allow 'self', or every default track is refused by the browser");
});

test('the player names why a track did not play instead of a generic line', () => {
  assert.match(room, /audio\.current\?\.error\?\.code/, 'the player must read the media error code');
  assert.match(room, /code===4\?/, 'a refused URL must be reported as such');
  assert.match(room, /code===3\?/, 'a damaged or unsupported file must be reported as such');
});
