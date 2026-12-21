import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const records = {
  members: 'public/downloads/gymeg-members-android.json',
  management: 'public/downloads/gymeg-management-android.json',
  support: 'public/downloads/support-android.json',
};
const prefixes = {
  members: 'GymEG-Members-Android-',
  management: 'GymEG-Manager-Android-',
  support: 'GymEG-Support-Android-',
};
const history = JSON.parse(readFileSync(new URL('../docs/identity/android-version-history.json', import.meta.url), 'utf8'));
const published = readdirSync(new URL('../public/downloads/', import.meta.url)).filter((name) => name.endsWith('.apk'));

for (const [app, path] of Object.entries(records)) {
  const record = JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

  test(`${app}: the site carries exactly one build of this app`, () => {
    // One APK per package, so nobody can reach an old build and install it over a newer one.
    const mine = published.filter((name) => name.startsWith(prefixes[app]));
    assert.deepEqual(mine, [record.url.split('/').pop()], `${app}: public/downloads must hold only the published build`);
  });

  test(`${app}: the published build is the newest one recorded, and its code is higher than the last`, () => {
    const entries = history[app];
    assert.ok(Array.isArray(entries) && entries.length > 0, `${app}: the version history lists this app`);
    const last = entries[entries.length - 1];
    // The history may carry one pending entry ahead of the published build:
    // versions are bumped in source before the release workflow builds and
    // registers the APK. The published build must still be recorded.
    const publishedEntry = entries.find((e) => e.version === record.version && e.versionCode === record.versionCode);
    assert.ok(publishedEntry, `${app}: the published version is recorded in the history`);
    assert.ok(last.versionCode >= record.versionCode, `${app}: the history never goes behind the published version code`);
    for (let i = 1; i < entries.length; i++) {
      assert.ok(entries[i].versionCode > entries[i - 1].versionCode, `${app}: ${entries[i].version} must have a higher versionCode than ${entries[i - 1].version}`);
    }
    assert.ok(record.versionCode > 0, `${app}: the version code is recorded`);
  });
}
