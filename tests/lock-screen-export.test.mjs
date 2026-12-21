// The closed-club screen is the last thing a club sees before it decides, so it has to carry the
// way out as well as the reason: a copy of the data it still owns, and one step towards paying.
// Written 2026-12-18.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('the lock screen offers the export only when it was given the club', () => {
  const src = read('app/subscription-state.tsx');
  assert.match(src, /owner\?:string/, 'the screen takes the club it may export');
  assert.match(src, /\{owner&&<button/, 'the export is rendered only when the club is known');
  assert.match(src, /downloadClubBackup\(owner/, 'it uses the shared download path, not its own');
});

test('every closed screen in the workspace passes the club through', () => {
  const src = read('app/workspace.tsx');
  const rendered = src.match(/<LockedScreen[\s\S]*?\/>/g) ?? [];
  assert.equal(rendered.length, 3, 'the three closed states are rendered here');
  for (const tag of rendered) assert.match(tag, /owner=\{packet\?\.owner\}/, `${tag} must pass the club`);
});

test('the download is bounded and falls back from version 3 to version 2', () => {
  const src = read('app/lib/backup-download.ts');
  const v3 = src.indexOf('downloadBackupV3(owner');
  const v2 = src.indexOf('downloadBackupText(owner');
  assert.ok(v3 > 0 && v2 > v3, 'version 3 is tried first, the version 2 body second');
  assert.match(src, /unsupportedBackend/, 'only a backend without version 3 falls back');
  assert.match(src, /DOWNLOAD_TIMEOUT_MS/, 'a download that never settles is bounded');
});

test('the screen says the record was not deleted and can be taken away', () => {
  const src = read('app/subscription-state.tsx');
  assert.match(src, /بياناتك تقدر تنزّلها من هنا في أي وقت/, 'the Arabic line names the export');
  assert.match(src, /can be downloaded from here at any time/, 'and so does the English one');
});
