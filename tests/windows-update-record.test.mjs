import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The record the update owes the user. The failure it removes, measured on a real runner: the
// installer shut the app down through RestartManager, which killed the updater before it could
// write the installer's exit code, so update.log stopped at "running the installer" while the app
// quietly came back on the new version. The repro failed on a missing line, not on a bad install.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const service = read('windows/UpdateService.cs');
const app = read('windows/App.xaml.cs');
const repro = read('windows/installer/verify-update.ps1');

test('the updater runs as a one-shot task that deletes itself, not as a child of the app', () => {
  assert.match(service, /schtasks\.exe \/Create \/TN/, 'the updater must be created as a task');
  assert.match(service, /\/Run \/TN \\?"\{TaskName\}/, 'the task must be started explicitly');
  assert.match(service, /schtasks\.exe \/Delete \/TN .*TaskName/, 'the task must be deleted by the updater itself');
  assert.match(service, /\} finally \{/, 'the deletion must sit in a finally, so a failure still cleans up');
});

test('the updater marks when it started the installer, so a later start can match the result', () => {
  assert.match(service, /installer started at /);
  assert.match(service, /installer exit code=/);
});

test('a start with no recorded result completes the record, or says it does not know', () => {
  assert.match(app, /RecordPendingInstallResult/);
  assert.match(app, /Task\.Run\(UpdateService\.RecordPendingInstallResult\)/, 'it must run off the UI thread');
  assert.match(service, /installer result unknown \(the updater did not record an exit code\)/);
  assert.ok(!/Log\("installer exit code=unknown/.test(service), 'the fallback must not look like the updater\'s own line');
  assert.match(service, /if\(at<started\)break;/, 'a stale install.log must never be read as this run');
});

test('the updater waits on the installer process, not on the children Setup launches', () => {
  assert.ok(!/-PassThru -Wait/.test(service), 'Start-Process -Wait also waits for the relaunched app');
  assert.match(service, /\$p\.WaitForExit\(600000\)/);
  assert.match(service, /\$code='timeout'/);
});

test('a failed installer still names itself, so the check fails on the version and not on silence', () => {
  assert.match(service, /installer could not start: /);
});

test('the repro still asserts all four lines', () => {
  for (const line of ['updater started for pid=', 'the app has exited; running the installer', 'installer exit code=', 'relaunching the app']) {
    assert.ok(repro.includes(line), `the repro must keep asserting "${line}"`);
  }
});
