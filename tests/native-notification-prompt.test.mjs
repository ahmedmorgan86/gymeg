import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const apps = {
  manager: ['mobile-android/management/src/com/pushtorq/management/MainActivity.java', 'mobile-android/management/AndroidManifest.xml'],
  members: ['mobile-android/members/src/com/pushtorq/members/MainActivity.java', 'mobile-android/members/AndroidManifest.xml'],
  support: ['android-support/src/com/gymos/support/MainActivity.java', 'android-support/AndroidManifest.xml'],
};
for (const [name, [java, manifest]] of Object.entries(apps)) {
  test(`${name} asks for notification permission natively on start and handles a blocked prompt`, () => {
    const source = readFileSync(new URL('../' + java, import.meta.url), 'utf8');
    assert.match(source, /protected void onResume\(\)\{super\.onResume\(\);askNotifications\(\);/);
    assert.match(source, /requestPermissions\(new String\[\]\{android\.Manifest\.permission\.POST_NOTIFICATIONS\},NOTIFY_PERMISSION\)/);
    assert.match(source, /ACTION_APP_NOTIFICATION_SETTINGS/);
    assert.match(source, /notifyPermissionResult\(code,permissions,grants\)/);
    assert.match(readFileSync(new URL('../' + manifest, import.meta.url), 'utf8'), /android\.permission\.POST_NOTIFICATIONS/);
  });
}
