import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../windows/App.xaml.cs', import.meta.url), 'utf8');
const mainSource = readFileSync(new URL('../windows/MainWindow.xaml.cs', import.meta.url), 'utf8');

test('Windows app enforces single instance, wakes tray window, and reports assembly version', () => {
  assert.match(appSource, /new Mutex\(true, InstanceMutexName, out bool isPrimary\)/);
  assert.match(appSource, /EventWaitHandle\.OpenExisting\(WakeEventName\)/);
  assert.match(appSource, /wake\.Set\(\)/);
  assert.match(mainSource, /InitSingleInstanceWake\(\)/);
  assert.match(mainSource, /Dispatcher\.Invoke\(ShowFromTray\)/);
  assert.doesNotMatch(mainSource, /version="1\.1\.22"/);
  assert.match(mainSource, /version=AppVersion/);
  assert.match(mainSource, /0x800700AA/);
  assert.match(mainSource, /static readonly string AppVersion=AppInfo\.Version;/);
  // Shortcuts belong to the installer now; the app must not create them through WScript.Shell.
  assert.doesNotMatch(mainSource, /WScript\.Shell/);
  const appInfo = readFileSync(new URL('../windows/AppInfo.cs', import.meta.url), 'utf8');
  assert.match(appInfo, /Assembly\.GetName\(\)\.Version/);
});
