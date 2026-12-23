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

test('the app and the site name the same current version, and the fallback is the one before it', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  const previous = release.match(/windowsPreviousVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site && previous);
  assert.equal(app[1], '1.1.37');
  assert.equal(site[1], '1.1.37');
  assert.equal(previous[1], '1.1.36');
});

test('the updater starts the installer, not the app, and only after the app has exited', () => {
  assert.match(service, /public static void StartDetachedUpdater\(string installerPath\)/);
  assert.match(service, /while\(\(Get-Date\) -lt \$deadline\)\{ if\(-not \(Get-Process -Id /);
  assert.match(service, /the app has exited; running the installer/);
  assert.match(update, /UpdateService\.StartDetachedUpdater\(path\);/);
  assert.doesNotMatch(update, /LaunchInstaller\(/);
});

test('the updater waits for the installer, records its exit code and the installer log', () => {
  // 2026-12-16: this used to assert `-PassThru -Wait`. That was the defect, not the contract:
  // -Wait also waits for the children Setup starts, and Setup's Run entry relaunches the app, so
  // the wait never returned and the exit code was never written. Three runner runs proved it. The
  // contract is "waits for the installer process and records what it returned", so the assertion
  // now pins the process handle and the bounded wait instead of the flag that hung.
  assert.match(service, /-PassThru; if\(\$p\.WaitForExit\(600000\)\)/);
  assert.doesNotMatch(service, /-PassThru -Wait/);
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
  assert.match(update, /PillWindow\?\.Say\("تعذر التحديث \("\+reason/);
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

  // The pill is its own top-level window now: a Border inside the shell is drawn under the WebView2
  // surface and never reaches the screen. It keeps the same corner, measured from the owner's client
  // area instead of from a Grid cell.
  const pillXaml = read('windows/UpdatePillWindow.xaml');
  const pillCode = read('windows/UpdatePillWindow.xaml.cs');
  assert.match(pillXaml, /x:Name="UpdatePill"/);
  assert.match(pillXaml, /x:Name="UpdatePill"[^>]*Visibility="Collapsed"/);
  assert.match(pillCode, /client\.Right - width - inset/);
  assert.match(pillCode, /client\.Bottom - height - inset/);
  // 23 December 2026: the Arabic phrase and its version are one right-to-left run now, so the pill
  // reads "تحديث 1.1.37" instead of letting the number jump to the front of the Arabic word.
  assert.match(update, /ShowPill\("\\u200Fتحديث \\u200E"\+check\.Manifest\.Version/);

  assert.match(update, /void HidePill\(\)/);
  assert.match(update, /UpdateService\.StartDetachedUpdater\(path\)/);
});
