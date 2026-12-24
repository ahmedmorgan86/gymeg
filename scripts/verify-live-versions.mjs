// What gymeg.com actually prints, page by page, against the release records.
// Run after a deploy: node scripts/verify-live-versions.mjs
//
// 24 December 2026: /downloads and the workspace settings named different builds for the same two
// apps, and nobody noticed until a person compared the two pages by eye. The repository can be made
// consistent and still serve an older build: the site picks up main about ten minutes after a merge,
// and a mirror can serve a snapshot. So this check reads the live pages, not the branch, and fails
// when any page prints a version that is not a published build, or when a download link the page
// advertises does not answer 200.
import {readFileSync} from 'node:fs';

const ORIGIN = process.env.GYMEG_ORIGIN ?? 'https://gymeg.com';
const record = (file) => JSON.parse(readFileSync(file, 'utf8'));
const management = record('public/downloads/gymeg-management-android.json');
const members = record('public/downloads/gymeg-members-android.json');
const support = record('public/downloads/support-android.json');
const windowsText = readFileSync('app/lib/windows-release-record.ts', 'utf8');
const windows = {
  version: /"version":\s*"([0-9.]+)"/.exec(windowsText)?.[1],
  url: /"url":\s*"([^"]+)"/.exec(windowsText)?.[1],
};
const published = {management, members, support, windows};
const allowed = new Set(Object.values(published).map((entry) => entry.version));

// Every page that prints a version to a visitor. /support-install is owner-only, so it is checked
// through its record instead of over the open web.
const PAGES = ['/downloads', '/en/downloads', '/management-install', '/member-install', '/windows-install', '/guides/manager', '/guides/members', '/guides/employees', '/guides/windows', '/guides/devices'];
const VERSION = /(?<![\d.])[0-9]+(?:\.[0-9]+){2}(?![\d.])/g;

const problems = [];
const seen = new Map();
for (const page of PAGES) {
  const response = await fetch(ORIGIN + page, {redirect: 'follow'});
  if (!response.ok) {
    problems.push(`${page} answered ${response.status}`);
    continue;
  }
  const html = await response.text();
  // Only what a reader sees: script bodies, inline styles and SVG path geometry carry numbers that
  // are not versions (a path coordinate pair, a formatted counter).
  const visible = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  const versions = [...new Set(visible.match(VERSION) ?? [])].sort();
  seen.set(page, versions);
  for (const version of versions) {
    if (!allowed.has(version)) problems.push(`${page} prints ${version}, which is not a published build (${[...allowed].join(', ')})`);
  }
}

// The downloads page must name each build a visitor can download.
for (const page of ['/downloads', '/en/downloads']) {
  const versions = seen.get(page) ?? [];
  for (const entry of [published.management, published.members, published.windows]) {
    if (!versions.includes(entry.version)) problems.push(`${page} does not print ${entry.version}`);
  }
}

// And every link the site advertises must be a file that exists.
for (const [name, entry] of Object.entries(published)) {
  if (!entry.url) {
    problems.push(`${name}: the record carries no download URL`);
    continue;
  }
  const target = entry.url.startsWith('http') ? entry.url : ORIGIN + entry.url;
  const head = await fetch(target, {method: 'HEAD', redirect: 'follow'});
  if (head.status !== 200) problems.push(`${name}: ${entry.url} answered ${head.status}`);
  console.log(`${name}: ${entry.version} -> ${entry.url} ${head.status}`);
}

for (const [page, versions] of seen) console.log(`${page}: ${versions.join(', ') || 'no version printed'}`);

if (problems.length) {
  console.error('\nLive version problems:\n- ' + problems.join('\n- '));
  process.exit(1);
}
console.log(`\nEvery live page prints one of the four published builds (${[...allowed].join(', ')}), and every advertised download answers 200.`);
