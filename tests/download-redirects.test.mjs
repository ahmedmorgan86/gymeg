import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import config from '../next.config.ts';

// A retired build must never be downloadable, even on a host that still has the old file on disk.
// Every version named in the redirect list points at the build that replaced it.
//
// 24 December 2026: the target used to be typed into next.config.ts (`current:'1.1.31'`) and this
// test read that string. The typed copy lagged the release record, so an old link was redirected to
// a file the release had already removed - a 404 on a link the site itself published. The target now
// comes from the record, and this test asks the config for the redirect it actually builds and
// compares the destination with the published file. It no longer cares how the target is written,
// only that a visitor following an old link lands on the build that is published.
const records = {
  Members: JSON.parse(readFileSync(new URL('../public/downloads/gymeg-members-android.json', import.meta.url), 'utf8')),
  Manager: JSON.parse(readFileSync(new URL('../public/downloads/gymeg-management-android.json', import.meta.url), 'utf8')),
  Support: JSON.parse(readFileSync(new URL('../public/downloads/support-android.json', import.meta.url), 'utf8')),
};
const published = readdirSync(new URL('../public/downloads/', import.meta.url)).filter((n) => n.endsWith('.apk'));

test('every retired version redirects to the build that replaced it', async () => {
  const redirects = await config.redirects();
  for (const [app, record] of Object.entries(records)) {
    const mine = redirects.filter((rule) => String(rule.source).startsWith(`/downloads/GymEG-${app}-Android-`));
    assert.ok(mine.length > 0, `${app}: the redirect list names this app`);
    for (const rule of mine) {
      assert.equal(rule.destination, record.url, `${app}: ${rule.source} must land on the published file ${record.url}, not ${rule.destination}`);
      assert.ok(!rule.destination.endsWith(String(rule.source).split('/').pop()), `${app}: the current version is not redirected`);
    }
  }
});

test('the only APK on disk is the published one', () => {
  for (const [app, record] of Object.entries(records)) {
    const mine = published.filter((name) => name.startsWith(`GymEG-${app}-Android-`));
    assert.deepEqual(mine, [record.url.split('/').pop()], `${app}: one build on disk`);
  }
});
