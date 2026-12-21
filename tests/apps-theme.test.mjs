import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('shipped app shells use the GymEG navy/purple theme, not the old #12101C', () => {
  for (const p of [
    'mobile-android/members/res/values/styles.xml',
    'mobile-android/members/res/values/colors.xml',
    'mobile-android/management/res/values/styles.xml',
    'mobile-android/management/res/values/colors.xml',
    'android-support/res/values/styles.xml',
    'android-support/res/values/colors.xml',
    'windows/MainWindow.xaml',
  ]) {
    const text = read(p);
    assert.ok(!text.includes('#12101C'), `${p}: old shell colour remains`);
    assert.ok(text.includes('#0D0918'), `${p}: navy shell colour missing`);
  }
  for (const p of [
    'mobile-android/members/res/values/styles.xml',
    'mobile-android/management/res/values/styles.xml',
    'android-support/res/values/styles.xml',
    'windows/MainWindow.xaml',
  ]) assert.ok(read(p).includes('#7C3AED'), `${p}: purple accent missing`);
});

test('app versions are bumped in manifest, gradle and history together', () => {
  const history = JSON.parse(read('docs/identity/android-version-history.json'));
  const apps = [
    ['members', 'mobile-android/members', '1.1.31', 38],
    ['management', 'mobile-android/management', '1.1.29', 34],
    ['support', 'android-support', '1.0.29', 33],
  ];
  for (const [app, dir, version, code] of apps) {
    assert.ok(read(`${dir}/AndroidManifest.xml`).includes(`android:versionCode="${code}" android:versionName="${version}"`), `${app} manifest`);
    assert.ok(read(`${dir}/build.gradle`).includes(`versionCode ${code}; versionName '${version}'`), `${app} gradle`);
    const last = history[app][history[app].length - 1];
    assert.deepEqual(last, {version, versionCode: code}, `${app} history`);
  }
});

// Rerun trigger: verify flaked on pre-existing lint annotations.

// Pending bump guards updated across release tests.
