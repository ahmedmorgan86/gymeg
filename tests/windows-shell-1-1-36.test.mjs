import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// What 1.1.36 promises, and why each line is here:
//
// 1. The update surface speaks both languages. Every other native surface in the shell (tray, splash,
//    music window, trial message) was already bilingual; the pill was the only one that was not, so a
//    user running the app in English could not read why an update failed.
// 2. A check that fails says so in one quiet line. Silence there reads as "you are up to date", and a
//    machine that cannot reach the site has no other way of learning it is old.
// 3. The evidence that the check really runs is a line in update.log, so the gates assert that line
//    instead of trusting the code that writes it.
// 4. The update workflow and the script it calls cannot drift apart again: the workflow used to pass
//    parameters the script no longer declared, which would have failed the moment anyone ran it.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const project = read('windows/GymOS.Windows.csproj');
const release = read('app/lib/windows-release.ts');
const update = read('windows/MainWindow.Update.cs');
const xaml = read('windows/MainWindow.xaml');
const service = read('windows/UpdateService.cs');
const repro = read('windows/installer/verify-update.ps1');
const quality = read('.github/workflows/quality.yml');
const e2e = read('.github/workflows/windows-update-e2e.yml');

test('1.1.36 is the version in the app and on the site, and 1.1.35 is the fallback', () => {
  const app = project.match(/<Version>([0-9]+\.[0-9]+\.[0-9]+)<\/Version>/);
  const site = release.match(/windowsSourceVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  const previous = release.match(/windowsPreviousVersion='([0-9]+\.[0-9]+\.[0-9]+)'/);
  assert.ok(app && site && previous);
  assert.equal(app[1], '1.1.36');
  assert.equal(site[1], '1.1.36');
  assert.equal(previous[1], '1.1.35');
});

test('the pill and its failure line carry the Arabic and the English, in the shell’s usual shape', () => {
  // The Arabic stays first, exactly as in the tray menu and the splash: "عربي / English".
  assert.match(update, /ShowPill\("تحديث "\+check\.Manifest\.Version\+" \/ Update "\+check\.Manifest\.Version/);
  assert.match(update, /"جارٍ تنزيل التحديث… \/ Downloading update…"/);
  assert.match(update, /"جارٍ تثبيت التحديث… \/ Installing update…"/);
  assert.match(update, /"تعذر التحديث \("\+reason\+"\) \/ Update failed/);
  assert.match(xaml, /x:Name="UpdatePillText"[^>]*Text="تحديث \/ Update"/);
});

test('a failed check is one quiet line, not a dialog and not a bar', () => {
  assert.match(update, /UpdateNoteText\.Text="تعذر التحقق من التحديث \/ Could not check for updates"/);
  assert.match(update, /void ShowCheckNote\(\)/);
  // Shown when the check failed, hidden the moment a check succeeds or offers something.
  assert.match(update, /UpdateService\.Log\(\$"check failed \(\{check\.Detail\}\); retrying in \{minutes\} minutes"\);\s*ShowCheckNote\(\);/);
  assert.match(update, /HidePill\(\);\s*HideCheckNote\(\);/);
  assert.match(update, /HideCheckNote\(\);\s*\}\s*\n\s*void HidePill/);
  assert.doesNotMatch(update, /MessageBox/, 'a check failure must never stop the user with a dialog');
  // The note sits in the same corner as the pill, over the page, and cannot be clicked.
  assert.match(xaml, /x:Name="UpdateNote"[^>]*HorizontalAlignment="Right"[^>]*Visibility="Collapsed"|x:Name="UpdateNote"[^>]*Visibility="Collapsed"[^>]*HorizontalAlignment="Right"/);
  assert.match(xaml, /x:Name="UpdateNote"[^>]*IsHitTestVisible="False"/);
  assert.match(xaml, /x:Name="UpdateNote"[^>]*Background="Transparent"/);
  assert.doesNotMatch(xaml, /x:Name="UpdateNote"[^>]*HorizontalAlignment="Stretch"/);
});

test('the check writes the comparison the gates read', () => {
  assert.match(service, /Log\(\$"manifest version=\{version\} current=\{AppInfo\.Version\} newer=\{newer\}/);
  // The proof drives the app's own check against a local feed and waits for that exact line.
  assert.match(repro, /Wait-LogLine "manifest version=\$\(\[regex\]::Escape\(\$FeedVersion\)\) current=\$\(\[regex\]::Escape\(\$installedRelease\)\) newer=True"/);
  // The always-on gate runs it, so a broken check cannot wait for a manual run.
  const from = quality.indexOf('Prove the app checks for updates');
  assert.ok(from > 0, 'quality.yml carries the check proof');
  const rest = quality.slice(from);
  const until = rest.indexOf('\n      - name:');
  const checkStep = until > 0 ? rest.slice(0, until) : rest;
  assert.match(checkStep, /-FeedCheck -FeedVersion '9\.9\.9'/);
});

test('the click half proves the refusal and the install through the pill', () => {
  assert.match(repro, /\[switch\]\$ClickThrough/);
  assert.match(repro, /Invoke-Pill \(Wait-Pill\)/);
  assert.match(repro, /Wait-LogLine 'download rejected: sha256 does not match the manifest'/);
  assert.match(repro, /a refused download still changed the install/);
  assert.match(repro, /Wait-LogLine 'installer exit code='/);
  assert.match(e2e, /-FeedCheck -ClickThrough/);
});

test('the proof prepares the feed before it copies anything into it', () => {
  // 2026-12-22, first run of this proof: the installer was copied into a feed directory that
  // Start-Feed had not created yet, so the step died after eleven seconds with "Could not find a
  // part of the path ...\gymeg-update-feed-<id>\GymEG-Setup-1.1.36.exe" and the app never started.
  const body = repro.slice(repro.indexOf('function Invoke-FeedCheck'));
  const created = body.indexOf('New-Item -ItemType Directory -Force -Path $FeedDirectory');
  const copied = body.indexOf('Copy-Item -LiteralPath $ToInstaller');
  assert.ok(created > 0, 'the feed directory is created inside the check');
  assert.ok(copied > 0, 'the installer is copied into the feed');
  assert.ok(created < copied, 'the directory exists before the copy');
});

test('nothing the proof writes is pointed at a path the workflow env context does not have', () => {
  // ${{ env.RUNNER_TEMP }} and ${{ env.LOCALAPPDATA }} are empty there, so every artifact pointed
  // at them uploaded nothing: the shell screenshot, the pill picture and both log sets.
  assert.match(repro, /\$env:GITHUB_WORKSPACE/);
  // Comments are stripped: the note explaining the defect quotes the expression it removed.
  const withoutComments = (text) => text.split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
  assert.doesNotMatch(withoutComments(quality), /\$\{\{ env\.(RUNNER_TEMP|LOCALAPPDATA) \}\}/);
  assert.doesNotMatch(withoutComments(e2e), /\$\{\{ env\.(RUNNER_TEMP|LOCALAPPDATA) \}\}/);
});

test('every parameter a workflow passes to the update proof is one the script declares', () => {
  // The defect this pins: windows-update-e2e.yml kept calling the script with -FromVersion/-ToVersion
  // and friends long after it was rewritten to take installer paths, so the workflow could not run at
  // all. Nothing catches that but a test, because the workflow is dispatch-only.
  const start = repro.indexOf('param(');
  assert.ok(start > 0, 'the proof declares its parameters');
  const block = repro.slice(start, repro.indexOf('\n)', start));
  const declared = new Set([...block.matchAll(/\[(?:string|switch|int)\]\$([A-Za-z][A-Za-z0-9]*)/g)].map((m) => m[1]));
  assert.ok(declared.size >= 5, `declared parameters: ${[...declared].join(', ')}`);
  const callers = [...quality.split('\n'), ...e2e.split('\n')]
    .map((line) => line.trim())
    .filter((line) => line.includes('verify-update.ps1') && !line.startsWith('#'));
  assert.ok(callers.length >= 2, 'both workflows still call the proof');
  for (const line of callers) {
    const passed = [...line.matchAll(/(?:^|\s)-([A-Za-z][A-Za-z0-9]*)/g)]
      .map((m) => m[1])
      .filter((name) => !['NoProfile', 'File'].includes(name));
    assert.ok(passed.length > 0, `no parameters found in: ${line}`);
    for (const name of passed) {
      assert.ok(declared.has(name), `the workflow passes -${name}, which verify-update.ps1 does not declare`);
    }
  }
});

test('the picture of the pill proves the pill is on the screen, not that it exists', () => {
  // 23 December: the step was green and the picture was a pure white window. UI Automation had found
  // the pill in the tree, and an element drawn over WebView2 is the classic case where the element
  // exists, the tree sees it, and nothing of it reaches the screen. The capture now reads the pixels
  // it just took instead of trusting the tree.
  assert.match(repro, /function Save-PillScreenshot\(\[string\]\$name, \$pill\)/);
  assert.match(repro, /Save-PillScreenshot 'windows-update-pill\.png' \$pill/);
  // The client area, not the window: GetWindowRect's invisible resize frame carried eight pixels of
  // the terminal behind the app down the right edge of the reviewed picture, and that read as the
  // banner wrapping.
  assert.match(repro, /GetClientRect/);
  assert.match(repro, /ClientToScreen/);
  // The pill's own colour, counted inside the rectangle UI Automation reports for it.
  assert.match(repro, /124, 58, 237/);
  assert.match(repro, /BoundingRectangle/);
  assert.match(repro, /not on the screen/);
  // And the page inside the WebView has to have painted: the app opens $Site/sign-in, so the feed
  // answers that path too, and a white window can no longer pass for a page.
  assert.match(repro, /13, 9, 24/);
  assert.match(repro, /WriteAllText\(\(Join-Path \$FeedDirectory 'sign-in\\index\.html'\), \$page\)/);
  assert.match(repro, /the window shows a white page/);
  // A failed proof still ships the frame it failed on.
  assert.match(quality, /- name: Keep the picture of the update pill\n\s+if: always\(\)/);
});
