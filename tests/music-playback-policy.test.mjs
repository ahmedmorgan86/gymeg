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

test('the content policy allows the host the bundled music is actually served from', () => {
  const host = config.match(/const base='(https:\/\/[^']+)'/);
  assert.ok(host, 'the /music/defaults redirect must name its storage host');
  const storageHost = new URL(host[1]).hostname;
  const sources = mediaSrc().split(/\s+/);
  const allowed = sources.some((source) => {
    if (source === storageHost) return true;
    if (source.startsWith('https://*.')) return storageHost.endsWith(source.slice('https://*'.length));
    return false;
  });
  assert.ok(allowed, `media-src (${mediaSrc()}) must allow ${storageHost}, or every default track is refused by the browser`);
});

test('the player names why a track did not play instead of a generic line', () => {
  assert.match(room, /audio\.current\?\.error\?\.code/, 'the player must read the media error code');
  assert.match(room, /code===4\?/, 'a refused URL must be reported as such');
  assert.match(room, /code===3\?/, 'a damaged or unsupported file must be reported as such');
});
