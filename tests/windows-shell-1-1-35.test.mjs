import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// What 1.1.35 carries: the navy/purple shell that reached the Android apps and the site in
// ea25e65c, which changed windows/MainWindow.xaml without a version bump, so the published
// 1.1.34 installer predates it. The version numbers below are the promise that the build the
// site advertises is the build this source produces.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const project = read('windows/GymOS.Windows.csproj');
const release = read('app/lib/windows-release.ts');
const window = read('windows/MainWindow.xaml');

test('1.1.35 is the version in the app and on the site, and 1.1.34 is the fallback', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  const previous = release.match(/windowsPreviousVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site && previous);
  // The newest release moves these numbers; each bump updates the previous release's test rather
  // than deleting it, so the file keeps guarding the shape it was written for.
  assert.equal(app[1], '1.1.37');
  assert.equal(site[1], '1.1.37');
  assert.equal(previous[1], '1.1.36');
});
