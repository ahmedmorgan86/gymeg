import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

// A retired build must never be downloadable, even on a host that still has the old file on disk.
// Every version named in the redirect list points at the build that replaced it.
const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
const records = {
  Members: JSON.parse(readFileSync(new URL('../public/downloads/gymeg-members-android.json', import.meta.url), 'utf8')),
  Manager: JSON.parse(readFileSync(new URL('../public/downloads/gymeg-management-android.json', import.meta.url), 'utf8')),
  Support: JSON.parse(readFileSync(new URL('../public/downloads/support-android.json', import.meta.url), 'utf8')),
};
const published = readdirSync(new URL('../public/downloads/', import.meta.url)).filter((n) => n.endsWith('.apk'));

test('every retired version redirects to the build that replaced it', () => {
  const block = config.slice(config.indexOf('function staleDownloads()'), config.indexOf('const config:NextConfig='));
  for (const [app, record] of Object.entries(records)) {
    const line = block.split('\n').find((l) => l.includes(`app:'${app}'`));
    assert.ok(line, `${app}: the redirect list names this app`);
    const current = /current:'([^']+)'/.exec(line)?.[1];
    assert.equal(current, record.version, `${app}: the redirect target is the published version`);
    const versions = [...(/versions:\[([^\]]+)\]/.exec(line)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.ok(versions.length > 0, `${app}: retired versions are listed`);
    assert.ok(!versions.includes(record.version), `${app}: the current version is not redirected`);
  }
});

test('the only APK on disk is the published one', () => {
  for (const [app, record] of Object.entries(records)) {
    const mine = published.filter((name) => name.startsWith(`GymEG-${app}-Android-`));
    assert.deepEqual(mine, [record.url.split('/').pop()], `${app}: one build on disk`);
  }
});
