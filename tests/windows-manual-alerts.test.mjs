import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The Windows manual used to say background alerts were not supported on Windows, while the shell
// ships HelperNotifications and the app's own settings card tells the user the opposite. The owner
// tested it on his own device on 7 December (1.1.31): the alert arrived with the window closed to
// the tray, and windows/HelperNotifications.cs is byte-identical from that build through 1.1.37.
// The manual now says what was measured, and this keeps the two from drifting apart again.

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const manual = read('docs/manuals-sources/windows.txt');
const helper = read('windows/HelperNotifications.cs');
const card = read('app/desktop-tools.tsx');

test('the Windows manual describes the background alerts that actually ship', () => {
  assert.match(manual, /إشعارات الخلفية توصل/);
  assert.match(manual, /background alerts also arrive in the taskbar/);
  assert.doesNotMatch(manual, /not currently supported on Windows/);
  assert.doesNotMatch(manual, /غير مدعوم حاليًا على Windows/);
  // The limitation that is real: the app has to be running in the taskbar.
  assert.match(manual, /قفلته تمامًا من أيقونته/);
  assert.match(manual, /quitting it from its tray icon stops the alerts/);
});

test('the manual and the app name the same source of alerts', () => {
  assert.match(helper, /api\/helper\/alerts/);
  assert.match(card, /تنبيهات الفريق اللي بتوصل للموبايل توصل كمان هنا في شريط المهام/);
  assert.match(card, /also arrive here in the taskbar/);
});
