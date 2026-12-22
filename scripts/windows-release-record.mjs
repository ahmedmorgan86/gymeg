// Writes app/lib/windows-release-record.json: the published Windows build, resolved once at build
// time from the same source of truth the site renders (windowsSourceVersion in
// app/lib/windows-release.ts), so a page render never depends on a live api.github.com call.
//
// Run by `npm run build` through the prebuild step, and by hand when a Windows release is
// published. It never fails the build: if the API is unreachable the record on disk stays as it
// was, and the guard test (tests/windows-release-record.test.mjs) is what refuses a stale one.
import {readFileSync, writeFileSync} from 'node:fs';

const LIB = 'app/lib/windows-release.ts';
const OUT = 'app/lib/windows-release-record.json';

const lib = readFileSync(LIB, 'utf8');
const version = /export const windowsSourceVersion='([^']+)'/.exec(lib)?.[1];
const repository = /const releaseRepository='([^']+)'/.exec(lib)?.[1];
if (!version || !repository) {
  console.error(`could not read the version or the repository out of ${LIB}; the record is unchanged`);
  process.exit(0);
}

const installer = `GymEG-Setup-${version}.exe`;
const url = `https://gymeg.com/downloads/windows/${installer}`;
const headers = {Accept: 'application/vnd.github+json', 'User-Agent': 'GymEG-download-service'};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

try {
  const response = await fetch(`https://api.github.com/repos/${repository}/releases/tags/windows-${version}`, {
    headers,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    console.error(`the release list answered ${response.status}; the record is unchanged`);
    process.exit(0);
  }
  const release = await response.json();
  const asset = (release.assets ?? []).find((a) => a.name === installer && a.state === 'uploaded');
  const digest = String(asset?.digest ?? '').replace(/^sha256:/, '').toLowerCase();
  if (release.draft !== false || !asset || !/^[a-f0-9]{64}$/.test(digest) || !(asset.size > 0) || !release.published_at) {
    console.error('the release does not carry the expected installer asset; the record is unchanged');
    process.exit(0);
  }
  const record = {
    version,
    url,
    sha256: digest,
    size: asset.size,
    publishedAt: release.published_at,
    generatedAt: new Date().toISOString(),
    source: `release windows-${version} in ${repository}`,
  };
  writeFileSync(OUT, JSON.stringify(record, null, 2) + '\n');
  console.log(`wrote ${OUT}: ${record.version}, ${record.size} bytes, published ${record.publishedAt}`);
} catch (error) {
  console.error(`could not reach the release list (${error?.name ?? error}); the record is unchanged`);
}
