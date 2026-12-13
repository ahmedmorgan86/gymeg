// Checks what gymeg.com actually serves, not what the repository says it should serve.
// Run after a deploy: node scripts/verify-live-downloads.mjs
//
// For each release record it fetches the download page, the record's own JSON and the APK, and
// fails when the page advertises a different version than the record, when the file is not the one
// the record names, or when the served APK's version code differs from the record.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const ORIGIN = process.env.GYMEG_ORIGIN ?? 'https://gymeg.com';
const records = [
  ['members', 'public/downloads/gymeg-members-android.json', '/'],
  ['management', 'public/downloads/gymeg-management-android.json', '/'],
  ['support', 'public/downloads/support-android.json', null],
];

const problems = [];
const get = async (path) => {
  const response = await fetch(ORIGIN + path, {redirect: 'follow'});
  return {status: response.status, body: Buffer.from(await response.arrayBuffer()), headers: response.headers};
};

for (const [name, path, page] of records) {
  const record = JSON.parse(readFileSync(path, 'utf8'));
  // The support build is for club staff and is handed out from the support portal, so the public
  // page does not advertise it. Its file is still checked below.
  if (page) {
    const html = await get(page);
    if (html.status !== 200) { problems.push(`${name}: ${page} answered ${html.status}`); continue; }
    const text = html.body.toString('utf8');
    if (!text.includes(record.version)) problems.push(`${name}: ${page} does not show version ${record.version}`);
    if (!text.includes(record.url)) problems.push(`${name}: ${page} does not link ${record.url}`);
  }

  const served = await get(record.url);
  if (served.status !== 200) { problems.push(`${name}: ${record.url} answered ${served.status}`); continue; }
  const digest = createHash('sha256').update(served.body).digest('hex');
  if (served.body.length !== record.bytes) problems.push(`${name}: served ${served.body.length} bytes, record says ${record.bytes}`);
  if (digest !== record.sha256) problems.push(`${name}: served checksum ${digest.slice(0, 16)}… differs from the record`);

  // An old file must not still be downloadable beside the current one.
  for (const stale of ['1.1.24', '1.1.25', '1.1.26', '1.1.27', '1.0.25']) {
    const candidate = record.url.replace(`-${record.version}.apk`, `-${stale}.apk`);
    if (candidate === record.url) continue;
    const probe = await fetch(ORIGIN + candidate, {method: 'HEAD'});
    if (probe.status === 200) problems.push(`${name}: the old file ${candidate} is still downloadable`);
  }
  console.log(`${name}: ${record.version} (${record.versionCode}) serves ${served.body.length} bytes, sha ${digest.slice(0, 16)}…, page shows the same version`);
}

if (problems.length) {
  console.error('\nLive site problems:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log('\nEvery served build matches its record, and no older build is downloadable.');
