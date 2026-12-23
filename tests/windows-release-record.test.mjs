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

// 22 December: a version bump lands before the release it names exists. Between the merge and the
// publish (about ten minutes) the record still names the published build while the repository builds
// the next one. That is the "pending" state the page renders, and the tests below used to read it as
// a stale record, which made every bump unmergeable. Each one keeps its steady-state guarantee and
// accepts exactly that window: the record must be complete, internally consistent and never ahead of
// the version this repository builds, and the page must say the new version is on its way.
const pending = record.version !== windowsSourceVersion;

const numeric = (value) => String(value).split('.').map((part) => Number(part));
const compareVersions = (a, b) => {
  const left = numeric(a);
  const right = numeric(b);
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
};

test('the record names the version this repository builds, or the published build it is about to replace', () => {
  if (!pending) {
    assert.equal(record.version, windowsSourceVersion, 'a stale record would print the wrong build');
    return;
  }
  assert.ok(compareVersions(record.version, windowsSourceVersion) < 0, 'the record can never name a build newer than this repository builds');
  assert.equal(windowsReleaseState(windowsSourceVersion, record).kind, 'pending');
  assert.equal(windowsReleaseState(windowsSourceVersion, record).published, record.version);
});

test('the record is a complete, usable release', () => {
  // The record is checked against the version it names, not against the one this repository builds:
  // while a bump is pending those differ, and the record still has to be a real, complete build.
  assert.equal(record.url, `https://gymeg.com/downloads/windows/${windowsInstallerName(record.version)}`);
  assert.match(record.url, new RegExp(`${windowsInstallerName(record.version).replace(/\./g, '\\.')}$`));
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
    if (pending) {
      // A pending record answers with no release at all, and still without a network call: the page
      // prints "on its way" from the record's own version instead of a half-filled line.
      assert.equal(info, null, 'a pending record has no published release to print');
      assert.equal(windowsReleaseState().kind, 'pending');
    } else {
      assert.ok(info, 'the record answers without the network');
      assert.equal(info.version, windowsSourceVersion);
      assert.equal(info.size, record.size);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('a repository version newer than the published record is a pending release, not silence', () => {
  // Built from a record one patch behind, instead of leaning on whichever build happens to be
  // committed: on 23 December 2026 the committed record became 1.1.37 and this test failed while
  // the behaviour it guards was right. The state, not the repository, is what is under test.
  const older = {...record, version: '1.1.36', url: 'https://gymeg.com/downloads/windows/GymEG-Setup-1.1.36.exe'};
  const pending = windowsReleaseState('1.1.37', older);
  assert.equal(pending.kind, 'pending');
  assert.equal(pending.version, '1.1.37');
  assert.equal(pending.published, '1.1.36');
  const line = windowsPendingLine('1.1.37', false);
  assert.match(line, /1\.1\.37/, "the sentence names the version that is coming");
  assert.match(line, /الطريق/);
  assert.match(windowsPendingLine('1.1.37', true), /1\.1\.37/);
});

test('a missing or broken record is unknown, never a half-filled line', () => {
  // Keyed on the version the record itself names, so the check is about the record being whole and
  // not about which version happens to be current.
  assert.equal(windowsReleaseState(record.version, {}).kind, 'unknown');
  assert.equal(windowsReleaseState(record.version, {...record, sha256: 'nope'}).kind, 'unknown');
  assert.equal(windowsReleaseState(record.version, {...record, size: 0}).kind, 'unknown');
  assert.equal(windowsReleaseState(record.version, {...record, publishedAt: ''}).kind, 'unknown');
});
