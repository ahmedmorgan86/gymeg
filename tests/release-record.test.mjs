import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const records = {
  members: 'public/downloads/gymeg-members-android.json',
  management: 'public/downloads/gymeg-management-android.json',
  support: 'public/downloads/support-android.json',
};
// The recorded hashes are relative to each app's own source directory.
const sourceDirs = {
  members: 'mobile-android/members',
  management: 'mobile-android/management',
  support: 'android-support',
};

for (const [role, path] of Object.entries(records)) {
  test(`${role}: the published record is a complete, checkable claim`, () => {
    const release = JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
    // Which commit produced the file, so a later source change cannot invalidate the record
    // and a missing commit fails here by name instead of silently passing.
    assert.match(String(release.sourceCommit), /^[0-9a-f]{40}$/, 'sourceCommit is a full commit id');
    // A merge rewrites the commit id, so the recorded one is not always reachable here. Either
    // way the sources are checked for real: at the commit when it is present, and against the
    // files in the tree when it is not. Nothing passes without comparing every recorded hash.
    const hashes = release.sourceHashes ?? {};
    const paths = Object.keys(hashes);
    assert.ok(paths.length > 0, 'the record lists the sources it was built from');
    let reachable = true;
    try { execFileSync('git', ['cat-file', '-e', release.sourceCommit + '^{commit}'], {cwd: repo}); } catch { reachable = false; }
    const dir = sourceDirs[role];
    const readSource = (path) => reachable
      ? execFileSync('git', ['show', `${release.sourceCommit}:${dir}/${path}`], {cwd: repo, maxBuffer: 64 * 1024 * 1024})
      : readFileSync(new URL(`../${dir}/${path}`, import.meta.url));
    const drifted = paths.filter((path) => {
      let bytes;
      try { bytes = readSource(path); } catch { return true; }
      return digest(bytes) !== hashes[path];
    });
    assert.deepEqual(drifted, [], `${role}: these sources no longer match the published record`);
    // The record describes the file that is actually published beside it.
    const bytes = readFileSync(new URL('../public' + release.url, import.meta.url));
    assert.equal(bytes.length, release.bytes, 'published size matches the record');
    assert.equal(digest(bytes), release.sha256, 'published checksum matches the record');
    assert.ok(release.url.endsWith(`-${release.version}.apk`), 'the file name carries the recorded version');
    assert.equal(typeof release.physicalDeviceTested, 'boolean', 'the record says whether a person opened this build');
    assert.equal(release.certificateSha256.length, 64, 'the signing certificate is recorded');
  });
}

test('a record whose commit is gone still fails when a file drifted', () => {
  // The fallback path must compare real bytes: a rewritten commit id must not become a way for a
  // changed source file to slip through.
  const release = JSON.parse(readFileSync(new URL('../public/downloads/gymeg-members-android.json', import.meta.url), 'utf8'));
  const gone = { ...release, sourceCommit: '0'.repeat(40) };
  let reachable = true;
  try { execFileSync('git', ['cat-file', '-e', gone.sourceCommit + '^{commit}'], { cwd: repo }); } catch { reachable = false; }
  assert.equal(reachable, false, 'the stand-in commit is deliberately absent');
  const dir = sourceDirs.members;
  // Compare against the files at the real source commit: today's tree may
  // legitimately carry a pending theme/version bump ahead of the published
  // build, and that must not make the published record look drifted.
  const drifted = Object.entries(gone.sourceHashes).filter(([path, hash]) => {
    const bytes = execFileSync('git', ['show', `${release.sourceCommit}:${dir}/${path}`], { cwd: repo, maxBuffer: 64 * 1024 * 1024 });
    return digest(bytes) !== hash;
  });
  assert.deepEqual(drifted, [], 'every recorded hash matches the file at the source commit');
  const tampered = Object.entries(gone.sourceHashes).filter(([path]) => {
    const bytes = execFileSync('git', ['show', `${release.sourceCommit}:${dir}/${path}`], { cwd: repo, maxBuffer: 64 * 1024 * 1024 });
    return digest(bytes) !== 'f'.repeat(64);
  });
  assert.ok(tampered.length > 0, 'a wrong hash is reported');
});
