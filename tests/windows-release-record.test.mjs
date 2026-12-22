import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  windowsSourceVersion,
  windowsInstallerUrl,
  windowsInstallerName,
  windowsReleaseInfo,
  windowsReleaseState,
  windowsPendingLine,
} from '../app/lib/windows-release.ts';

// /windows-install used to build its version line from an anonymous api.github.com call at render
// time with a four second timeout and six ways to return null - and null dropped the whole line,
// so a visitor could land on the download page with no version and no size. The record is now
// written at build time from windowsSourceVersion, and nothing at render touches the network.

import {windowsReleaseRecord as record} from '../app/lib/windows-release-record.ts';

test('the record names the version this repository builds', () => {
  assert.equal(record.version, windowsSourceVersion, 'a stale record would print the wrong build');
});

test('the record is a complete, usable release', () => {
  assert.equal(record.url, windowsInstallerUrl);
  assert.match(record.url, new RegExp(`${windowsInstallerName(windowsSourceVersion).replace(/\./g, '\\.')}$`));
  assert.ok(record.size > 0, 'a size of zero is not a build');
  assert.match(record.sha256, /^[a-f0-9]{64}$/);
  assert.ok(Number.isFinite(Date.parse(record.publishedAt)));
});

test('the page render makes no network call at all', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('the page must not fetch');
  };
  try {
    const info = await windowsReleaseInfo();
    assert.ok(info, 'the record answers without the network');
    assert.equal(info.version, windowsSourceVersion);
    assert.equal(info.size, record.size);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a repository version newer than the published record is a pending release, not silence', () => {
  const pending = windowsReleaseState('1.1.36', record);
  assert.equal(pending.kind, 'pending');
  assert.equal(pending.version, '1.1.36');
  assert.equal(pending.published, record.version);
  const line = windowsPendingLine('1.1.36', false);
  assert.match(line, /1\.1\.36/, 'the sentence names the version that is coming');
  assert.match(line, /الطريق/);
  assert.match(windowsPendingLine('1.1.36', true), /1\.1\.36/);
});

test('a missing or broken record is unknown, never a half-filled line', () => {
  assert.equal(windowsReleaseState(windowsSourceVersion, {}).kind, 'unknown');
  assert.equal(windowsReleaseState(windowsSourceVersion, {...record, sha256: 'nope'}).kind, 'unknown');
  assert.equal(windowsReleaseState(windowsSourceVersion, {...record, size: 0}).kind, 'unknown');
  assert.equal(windowsReleaseState(windowsSourceVersion, {...record, publishedAt: ''}).kind, 'unknown');
});
