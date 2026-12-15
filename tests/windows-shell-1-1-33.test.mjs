import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// What 1.1.33 promises, checked against the source that ships it. Same contract as the 1.1.32 test:
// structural assertions on the code that carries each promise, because the Windows build cannot be
// compiled or run here. The real proof stays the published installer on a real machine.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const project = read('windows/GymOS.Windows.csproj');
const service = read('windows/UpdateService.cs');
const update = read('windows/MainWindow.Update.cs');
const release = read('app/lib/windows-release.ts');

test('1.1.33 is the version in the app and on the site, and 1.1.32 is the fallback', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  const previous = release.match(/windowsPreviousVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site && previous);
  assert.equal(app[1], '1.1.33');
  assert.equal(site[1], '1.1.33');
  assert.equal(previous[1], '1.1.32');
});

test('a download writes a line before the first byte, with the url and the expected size', () => {
  assert.match(service, /Log\(\$"download start \{manifest\.Url\} version=\{manifest\.Version\} expected=\{manifest\.Size\} bytes/);
  const start = service.indexOf('download start');
  const request = service.indexOf('Http.GetAsync(manifest.Url');
  assert.ok(start > 0 && request > start, 'the start line is written before the request');
});

test('the installer keeps its own log next to ours', () => {
  assert.match(service, /\/LOG=/);
  assert.match(service, /install\.log/);
});

test('a detached watcher outlives the app and records how the install ended', () => {
  assert.match(service, /static void WatchInstaller\(/);
  assert.match(service, /install-watch\.ps1/);
  assert.match(service, /UseShellExecute=false,CreateNoWindow=true/);
  assert.match(service, /installer finished pid=/);
  assert.match(service, /installer watcher started for pid=/);
});

test('the installer is launched without a shell so the pid is real', () => {
  assert.match(service, /new System\.Diagnostics\.ProcessStartInfo\(path,arguments\)\{UseShellExecute=false\}/);
  assert.match(service, /installer started pid=/);
});

test('a failed update names the reason in the banner, not only in the log', () => {
  assert.match(update, /var reason=ex\.GetType\(\)\.Name\+": "\+ex\.Message;/);
  assert.match(update, /UpdateBannerText\.Text="تعذر التحديث التلقائي \("\+reason/);
  assert.match(update, /UpdateService\.Log\("update failed: "/);
});
