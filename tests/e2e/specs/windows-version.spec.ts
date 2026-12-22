import {test, expect} from '@playwright/test';

// The Windows build the site offers must be the build the repository publishes.
//
// The alert this guards against was a false positive that cost three mornings: the site said
// 1.1.34, the reviewer looked in the gymeg-downloads repository and saw 1.1.31. Releases from
// 1.1.32 onwards live in the gymeg repository instead, so the old repository is the wrong
// place to look, not a stale publish. The contract is between the page and the file the
// download actually hands out.
//
// There are three states, and the run always says which one it judged:
//
//   1. published - the page names a build that exists as a release. Compare the page, the
//      release, the file name the download proposes and the byte size it declares.
//   2. pending   - the page names a build NEWER than the newest published release. That is the
//      legitimate state of a version-bump pull request, because the release is published by a
//      push to main and cannot exist before the merge. In this state the file does not exist yet,
//      so the assertion is the opposite one: nothing may hand out a build that has not been
//      published. /api/windows/latest and the download route must both refuse the pending
//      version rather than serve the previous one, and a page OLDER than the published release
//      is a failure, not a pending release.
//   3. unavailable - api.github.com refused this runner (it rate-limits anonymous callers per IP,
//      which turned this required check red on 2026-12-22 with the site correct). The reference
//      falls back to /api/windows/latest, our own endpoint and the one the app reads. Only when
//      both are unavailable does the spec skip, and it says so with both statuses.

const REPO = 'ahmedmorgan86/gymeg';
const headers: Record<string, string> = {Accept: 'application/vnd.github+json'};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

const parts = (v: string) => v.split('.').map((n) => Number(n));
function isNewer(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) {
    const [left, right] = [x[i] ?? 0, y[i] ?? 0];
    if (left !== right) return left > right;
  }
  return false;
}

test('the download hands out the Windows build the page names', async ({request}) => {
  let rel = await request.get(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {headers});
  if (!rel.ok()) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    rel = await request.get(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {headers});
  }
  const releaseStatus = rel.status();

  const page = await request.get('/windows-install');
  expect(page.ok(), 'the install page answers').toBeTruthy();
  const text = await page.text();

  // The version the page advertises is the installer it names, so the page cannot name one build
  // and link another.
  const named = [...text.matchAll(/GymEG-Setup-(\d+\.\d+\.\d+)\.exe/g)].map((m) => m[1]);
  expect(named.length, 'the page names the installer it offers').toBeGreaterThan(0);
  const pageVersion = named[0];

  if (rel.ok()) {
    const releases = (await rel.json()) as Array<{tag_name: string; published_at: string; assets: Array<{name: string; size: number}>}>;
    const newest = releases
      .filter((r) => /^windows-\d/.test(r.tag_name))
      .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))[0];
    expect(newest, 'a windows-* release exists').toBeTruthy();
    const asset = newest.assets.find((a) => a.name.endsWith('.exe'));
    expect(asset, `release ${newest.tag_name} carries an installer`).toBeTruthy();
    const publishedVersion = newest.tag_name.replace(/^windows-/, '');

    if (pageVersion === publishedVersion) {
      // State 1: the page names a published build. Everything must agree with the release.
      expect(text, 'the page states the published size').toContain(`${Math.round(asset!.size / 1048576)}`);
      const dl = await request.get('/downloads/windows', {headers: {Range: 'bytes=0-0'}, maxRedirects: 0});
      expect(dl.status(), 'the download endpoint answers').toBeLessThan(400);
      expect(dl.headers()['content-disposition'] ?? '', `the download names ${asset!.name}`).toContain(asset!.name);
      const total = Number((dl.headers()['content-range'] ?? '').split('/')[1] ?? dl.headers()['content-length'] ?? 0);
      expect(total, `the download is the ${publishedVersion} installer`).toBe(asset!.size);
      test.info().annotations.push({type: 'warning', description: `judged the published state: the page and release windows-${publishedVersion} agree.`});
      return;
    }

    // State 2: pending release. Only legitimate when the page is AHEAD of what is published.
    expect(
      isNewer(pageVersion, publishedVersion),
      `the page names ${pageVersion} and the newest published release is ${publishedVersion}. A page older than the published build is a stale site, not a pending release.`,
    ).toBeTruthy();

    const latest = await request.get('/api/windows/latest');
    const latestStatus = latest.status();
    if (latest.ok()) {
      // If the manifest answers at all it must name the build the page names, never the previous one.
      const meta = (await latest.json()) as {version: string};
      expect(meta.version, `while ${pageVersion} is pending, the manifest must not still offer ${meta.version}`).toBe(pageVersion);
    } else {
      expect(latestStatus, 'an unpublished build must be reported as unavailable, not as an error').toBe(503);
    }

    const dl = await request.get('/downloads/windows', {headers: {Range: 'bytes=0-0'}, maxRedirects: 0});
    if (dl.ok()) {
      // It may serve the build only if it really is the pending one; it may never serve the previous
      // one under the page's name.
      expect(dl.headers()['content-disposition'] ?? '', 'a served download must name the pending build').toContain(`GymEG-Setup-${pageVersion}.exe`);
    } else {
      expect(dl.status(), 'a refused download must be a clean refusal').toBeGreaterThanOrEqual(400);
      expect(dl.headers()['content-disposition'] ?? '', 'a refused download must not claim a file name').not.toContain(`GymEG-Setup-${pageVersion}.exe`);
    }

    test.info().annotations.push({
      type: 'warning',
      description: `judged the pending-release state: the page names ${pageVersion}, the newest published release is windows-${publishedVersion}. Nothing may hand out ${pageVersion} before it is published; /api/windows/latest answered ${latestStatus} and the download route answered ${dl.status()}.`,
    });
    return;
  }

  // State 3: api.github.com refused this runner. Use our own endpoint as the reference.
  const latest = await request.get('/api/windows/latest');
  const latestStatus = latest.status();
  test.skip(
    !latest.ok(),
    `both references are unavailable: the GitHub release list answered ${releaseStatus} and /api/windows/latest answered ${latestStatus}`,
  );
  const meta = (await latest.json()) as {version: string; url: string; size: number};
  expect(meta.version, '/api/windows/latest names a version').toMatch(/^\d+\.\d+\.\d+$/);
  expect(meta.size, '/api/windows/latest names a byte size').toBeGreaterThan(0);
  const fileName = meta.url.split('/').pop() ?? '';
  expect(text, 'the page names the version the manifest serves').toContain(meta.version);
  expect(text, 'the page states the size the manifest serves').toContain(`${Math.round(meta.size / 1048576)}`);
  const dl = await request.get('/downloads/windows', {headers: {Range: 'bytes=0-0'}, maxRedirects: 0});
  expect(dl.status(), 'the download endpoint answers').toBeLessThan(400);
  expect(dl.headers()['content-disposition'] ?? '', `the download names ${fileName}`).toContain(fileName);
  const total = Number((dl.headers()['content-range'] ?? '').split('/')[1] ?? dl.headers()['content-length'] ?? 0);
  expect(total, `the download is the ${meta.version} installer`).toBe(meta.size);
  test.info().annotations.push({
    type: 'warning',
    description: `the GitHub release list answered ${releaseStatus}; judged against /api/windows/latest, which serves ${meta.version}.`,
  });
});
