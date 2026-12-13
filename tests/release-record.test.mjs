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

for (const [role, path] of Object.entries(records)) {
  test(`${role}: the published record is a complete, checkable claim`, () => {
    const release = JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
    // Which commit produced the file, so a later source change cannot invalidate the record
    // and a missing commit fails here by name instead of silently passing.
    assert.match(String(release.sourceCommit), /^[0-9a-f]{40}$/, 'sourceCommit is a full commit id');
    let reachable = true;
    try { execFileSync('git', ['cat-file', '-e', release.sourceCommit + '^{commit}'], {cwd: repo}); } catch { reachable = false; }
    assert.ok(reachable, `source commit ${release.sourceCommit} must be in this checkout`);
    // The record describes the file that is actually published beside it.
    const bytes = readFileSync(new URL('../public' + release.url, import.meta.url));
    assert.equal(bytes.length, release.bytes, 'published size matches the record');
    assert.equal(digest(bytes), release.sha256, 'published checksum matches the record');
    assert.ok(release.url.endsWith(`-${release.version}.apk`), 'the file name carries the recorded version');
    assert.equal(typeof release.physicalDeviceTested, 'boolean', 'the record says whether a person opened this build');
    assert.equal(release.certificateSha256.length, 64, 'the signing certificate is recorded');
  });
}
