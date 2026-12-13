import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// A build's file name changes with every release, so a long cache on /downloads only ever serves
// stale bytes after a rollback or a retired build. The records the page reads its numbers from must
// never be cached at all, or the page can show a version the site no longer serves.
const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');

test('downloads are cached for minutes, not a day', () => {
  const rule = /source:'\/downloads\/:file\*\.apk',headers:\[([^\]]+)\]/.exec(config)?.[1] ?? '';
  assert.match(rule, /Cache-Control/, 'the apk rule sets a cache header');
  assert.match(rule, /max-age=300/, 'five minutes');
  assert.match(rule, /must-revalidate/, 'a stale copy is revalidated before it is used');
  assert.doesNotMatch(rule, /max-age=86400/, 'no day-long cache on a release file');
});

test('the release records are never cached', () => {
  const rule = /source:'\/downloads\/:file\*\.json',headers:\[([^\]]+)\]/.exec(config)?.[1] ?? '';
  assert.match(rule, /no-store/, 'the records are fetched fresh every time');
});
