import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// What 1.1.32 promises, checked against the source that ships it. These are structural assertions on
// purpose: the Windows build cannot be compiled or run here, so the next best proof is that the code
// that carries each promise is present and wired, and the real proof stays the published installer.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const project = read('windows/GymOS.Windows.csproj');
const xaml = read('windows/MainWindow.xaml');
const pillXaml = read('windows/UpdatePillWindow.xaml');
const window = read('windows/MainWindow.xaml.cs');
const update = read('windows/MainWindow.Update.cs');
const chrome = read('windows/MainWindow.Chrome.cs');
const service = read('windows/UpdateService.cs');
const helper = read('windows/HelperNotifications.cs');
const commands = read('windows/DesktopCommands.cs');
const manifest = read('windows/app.manifest');
const release = read('app/lib/windows-release.ts');
const workflow = read('.github/workflows/windows-release.yml');

test('the app version and the version the site advertises are the same number', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site);
  assert.equal(app[1], site[1]);
  // 15 December: the pinned number moved to 1.1.33 with the release that carries the install-path
  // logging. The promise this test makes is that the two numbers agree, not that they are 1.1.32.
  assert.equal(app[1], '1.1.36');
});

test('the window is per-monitor DPI aware instead of system aware', () => {
  assert.match(project, /<ApplicationManifest>app\.manifest<\/ApplicationManifest>/);
  assert.match(manifest, /PerMonitorV2/);
  assert.match(manifest, /level="asInvoker"/);
});

test('the window fits the display it opens on and asks for a dark title bar', () => {
  assert.match(chrome, /SystemParameters\.WorkArea/);
  assert.match(chrome, /Math\.Min\(Width,work\.Width\)/);
  assert.match(chrome, /Math\.Min\(Height,work\.Height\)/);
  assert.match(chrome, /DwmSetWindowAttribute/);
  assert.match(chrome, /DwmUseImmersiveDarkMode=20/);
  assert.match(window, /InitWindowChrome\(\)/);
});

// 15 December: the owner asked for no bars in the shell, so the footer that carried the version and
// the manual check button is gone. The promise kept here is that the app still checks, still knows
// when it is current, and still retries a failed check; the surface it says so on is the pill, and
// the manual check returns in the account menu.
test('the app still checks for updates, knows when it is current, and retries a failed check', () => {
  assert.match(pillXaml, /x:Name="UpdatePill"/);
  assert.match(update, /State=="current"/);
  assert.match(update, /ScheduleRetry\(/);
  assert.match(service, /public static async Task<Check> CheckAsync/);
  assert.match(service, /"error"/);
});

test('the update path keeps a log a failed update can be read from', () => {
  assert.match(service, /File\.AppendAllText\(Path\.Combine\(root,"update\.log"\)/);
  assert.match(update, /UpdateService\.Log\("update failed: "/);
});

test('a notification opens the screen the alert is about', () => {
  assert.match(helper, /Action<string,string,string\?> toast/);
  assert.match(helper, /alert\.TryGetProperty\("url"/);
  assert.match(helper, /toast\(title,text,AlertPath\(url\)\)/);
  assert.match(window, /void ToastMessage\(string title,string body,string\? path=null\)/);
  assert.match(window, /ToastPath=NormalizeAlertPath\(path\)/);
  assert.match(window, /ShowFromTray\(\);OpenToastTarget\(\);/);
  assert.match(chrome, /Browser\.CoreWebView2\.Navigate\(Site\+path\)/);
  assert.match(chrome, /value\[0\]!='\/'/);
  assert.match(window, /TryGetProperty\("url",out var tp\)/);
});

test('music says what it did, and an announcement no longer closes the provider', () => {
  assert.match(commands, /"musicDuck"/);
  assert.match(window, /case "musicDuck"/);
  assert.match(window, /DuckMusic\(ducked\)/);
  assert.match(chrome, /MusicPlayer\.SetMuted\(duck\)/);
  assert.match(window, /PostMusicResult\(false,"unsupported-host"\)/);
  assert.match(window, /PostMusicResult\(true,"opened"\)/);
  assert.match(window, /DesktopLog\.Write\("music"/);
  assert.doesNotMatch(window, /if\(duck\)StopMusic\(\)/);
});

test('the music page stops claiming a provider opened when the shell says it did not', () => {
  const room = read('app/music-room.tsx');
  assert.match(room, /gymos-music-result/);
  assert.match(room, /action:'musicDuck'/);
  // 15 December: the music page names the published version, which is 1.1.33 with this release.
  // The promise is that the page names the version the release publishes, not that it is 1.1.32.
  assert.match(room, /1\.1\.34/);
});

test('the Windows build publishes when someone dispatches it, and refuses to publish twice', () => {
  // 23 December 2026: this used to read "publishes itself when the shell changes". Merging #1089
  // published windows-1.1.36 five minutes later, with nobody deciding to ship it, while the picture
  // of that build's update banner was still in question. A release is an explicit act now: the bump
  // is merged, then someone dispatches the workflow on main.
  assert.doesNotMatch(workflow, /^\s*push:\s*$/m, 'a push to main must not start a release');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /windowsSourceVersion/);
  assert.match(workflow, /already published/);
});
