import {test, expect} from '@playwright/test';

// The Windows build the site offers must be the build the repository publishes.
//
// The alert this guards against was a false positive that cost three mornings: the site said
// 1.1.34, the reviewer looked in the gymeg-downloads repository and saw 1.1.31. Releases from
// 1.1.32 onwards live in the gymeg repository instead, so the old repository is the wrong
// place to look, not a stale publish. The contract is between the page and the file the
// download actually hands out, so this spec reads the newest windows-* release from the
// repository that carries it, then checks that the install page names the same version and size, and
// that the download itself hands out that file name and byte size.

const REPO = 'ahmedmorgan86/gymeg';
const headers: Record<string, string> = {Accept: 'application/vnd.github+json'};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

test('the download hands out the Windows build the page names', async ({request}) => {
  // The release list is the only thing here that is not our own site, and the GitHub API
  // rate-limits anonymous callers per IP: a shared runner IP gets a 403 through no fault of the
  // commit. On 2026-12-22 that turned this required check red on both projects while the site was
  // correct - the page named 1.1.35 and the download handed out GymEG-Setup-1.1.35.exe at
  // 56,730,321 bytes, matching release windows-1.1.35 exactly. So the call is retried once, and a
  // refusal from api.github.com skips the spec with the status instead of failing the commit.
  // Every product assertion below still runs whenever the list answers.
  let rel = await request.get(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {headers});
  if (!rel.ok()) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    rel = await request.get(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {headers});
  }
  const releaseStatus = rel.status();
  const dependencyDown = [403, 429, 500, 502, 503, 504].includes(releaseStatus);
  test.skip(
    dependencyDown,
    `the release list answered ${releaseStatus}: the GitHub API is unavailable from this runner, so this run proves nothing about the site either way`,
  );
  expect(rel.ok(), `the release list answers (status ${releaseStatus})`).toBeTruthy();
  const releases = (await rel.json()) as Array<{tag_name: string; published_at: string; assets: Array<{name: string; size: number}>}>;
  const newest = releases
    .filter((r) => /^windows-\d/.test(r.tag_name))
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))[0];
  expect(newest, 'a windows-* release exists').toBeTruthy();
  const version = newest.tag_name.replace(/^windows-/, '');
  const asset = newest.assets.find((a) => a.name.endsWith('.exe'));
  expect(asset, `release ${newest.tag_name} carries an installer`).toBeTruthy();

  // The download is the file itself: ask for one byte and read the headers, so the test never
  // pulls 50 MB. The filename it proposes and the total size it declares are the user's copy.
  const dl = await request.get('/downloads/windows', {headers: {Range: 'bytes=0-0'}, maxRedirects: 0});
  expect(dl.status(), 'the download endpoint answers').toBeLessThan(400);
  // The page names the build it offers, and the numbers are the release's own.
  const page = await request.get('/windows-install');
  expect(page.ok()).toBeTruthy();
  const text = await page.text();
  expect(text, 'the page names the published version').toContain(version);
  expect(text, 'the page states the published size').toContain(`${Math.round(asset!.size / 1048576)}`);

  const disposition = dl.headers()['content-disposition'] ?? '';
  expect(disposition, 'the download names the published installer').toContain(asset!.name);
  const total = Number((dl.headers()['content-range'] ?? '').split('/')[1] ?? dl.headers()['content-length'] ?? 0);
  expect(total, `the download is the ${version} installer`).toBe(asset!.size);
});
