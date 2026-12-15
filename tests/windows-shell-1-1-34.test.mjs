import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// What 1.1.34 promises. The failure it removes: the app used to start the installer and close in
// the same breath, so the installer raced the app's own files, and a failed install left the app
// back on the old version with nothing written anywhere.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const project = read('windows/GymOS.Windows.csproj');
const service = read('windows/UpdateService.cs');
const update = read('windows/MainWindow.Update.cs');
const release = read('app/lib/windows-release.ts');
const iss = read('windows/installer/GymEG.iss');

test('1.1.34 is the version in the app and on the site, and 1.1.33 is the fallback', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  const previous = release.match(/windowsPreviousVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site && previous);
  assert.equal(app[1], '1.1.34');
  assert.equal(site[1], '1.1.34');
  assert.equal(previous[1], '1.1.33');
});

test('the updater starts the installer, not the app, and only after the app has exited', () => {
  assert.match(service, /public static void StartDetachedUpdater\(string installerPath\)/);
  assert.match(service, /while\(\(Get-Date\) -lt \$deadline\)\{ if\(-not \(Get-Process -Id /);
  assert.match(service, /the app has exited; running the installer/);
  assert.match(update, /UpdateService\.StartDetachedUpdater\(path\);/);
  assert.doesNotMatch(update, /LaunchInstaller\(/);
});

test('the updater waits for the installer, records its exit code and the installer log', () => {
  assert.match(service, /-PassThru -Wait/);
  assert.match(service, /installer exit code=/);
  assert.match(service, /install\.log: /);
  assert.match(service, /\/LOG=/);
});

test('the app comes back either way, and the record says what happened', () => {
  assert.match(service, /relaunching the app/);
  assert.match(service, /the app executable is missing after the install; nothing to relaunch/);
});

test('the installer is told to expect the app to be running', () => {
  assert.match(iss, /CloseApplications=yes/);
  assert.match(iss, /RestartApplications=no/);
});

test('a download still says it started, and a failure still names its reason', () => {
  assert.match(service, /download start \{manifest\.Url\} version=\{manifest\.Version\} expected=\{manifest\.Size\} bytes/);
  assert.match(update, /UpdatePillText\.Text="تعذر التحديث \("\+reason/);
});

// 15 December, same day: the owner asked for no bars in the shell. The update lives on a small pill
// in the bottom corner instead, and the footer that carried the version is gone.
test('the shell has no bars: no update strip and no footer', () => {
  const xaml = read('windows/MainWindow.xaml');
  assert.doesNotMatch(xaml, /x:Name="UpdateBanner"/);
  assert.doesNotMatch(xaml, /x:Name="FooterBar"/);
  assert.doesNotMatch(xaml, /x:Name="VersionText"/);
  assert.doesNotMatch(xaml, /x:Name="CheckStateText"/);
});

test('the update is a pill in the bottom corner that only appears when there is one', () => {
  const xaml = read('windows/MainWindow.xaml');
  assert.match(xaml, /x:Name="UpdatePill"/);
  assert.match(xaml, /HorizontalAlignment="Right" VerticalAlignment="Bottom"/);
  assert.match(xaml, /x:Name="UpdatePill"[^>]*Visibility="Collapsed"/);
  assert.match(update, /ShowPill\("تحديث "\+check\.Manifest\.Version/);
  assert.match(update, /void HidePill\(\)/);
  assert.match(update, /UpdateService\.StartDetachedUpdater\(path\)/);
});
