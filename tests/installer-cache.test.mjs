import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 23 December 2026: the download link answered "which build is current" and was cached, so an edge
// could hand the previous installer to a machine whose manifest already named the new one. The
// desktop updater verifies the SHA-256 and refuses the file, which is a broken update with nothing on
// screen to explain it. The rule: the bare path is never stored, the versioned path always can be,
// because its name is the version.
const lib = readFileSync(new URL('../app/lib/windows-installer.ts', import.meta.url), 'utf8');
const live = readFileSync(new URL('../app/downloads/windows/route.ts', import.meta.url), 'utf8');
const versioned = readFileSync(new URL('../app/downloads/windows/[file]/route.ts', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../worker/gymeg-failover.js', import.meta.url), 'utf8');

test('the bare download path is never stored by a cache', () => {
  assert.match(lib, /const CACHE_LIVE = 'no-store'/, 'the live path says no-store');
  assert.match(lib, /installerResponse\(request: Request, cache: string = CACHE_LIVE\)/, 'the bare route defaults to it');
  assert.doesNotMatch(live, /CACHE_VERSIONED/, 'the bare route does not opt into the long cache');
});

test('the versioned download path is stored for a year, because its name is the version', () => {
  assert.match(lib, /CACHE_VERSIONED = 'public, max-age=31536000, immutable'/);
  assert.match(versioned, /installerResponse\(request, CACHE_VERSIONED\)/);
  assert.match(versioned, /installerHead\(CACHE_VERSIONED\)/);
});

test('the worker does not keep the bare installer in its own cache', () => {
  assert.match(worker, /if \(pathname === INSTALLER_PATH\) return null;/);
  assert.match(worker, /INSTALLER_VERSIONED_MAX_AGE_S = 3600/, 'the versioned path keeps its hour');
});
