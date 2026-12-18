import {test, expect} from '@playwright/test';

// The Windows build the site offers must be the build the repository publishes.
//
// The alert this guards against was a false positive that cost three mornings: the site said
// 1.1.34, the reviewer looked in the gymeg-downloads repository and saw 1.1.31. Releases from
// 1.1.32 onwards live in the gymeg repository instead, so the old repository is the wrong
// place to look, not a stale publish. The contract is between the page and the file the
// download actually hands out, so this spec reads the newest windows-* release from the
// repository that carries it, then checks the filename and the declared size of the download
// itself. The install page names no version, so the file is the only truth worth asserting.

const REPO = 'ahmedmorgan86/gymeg';
const headers: Record<string, string> = {Accept: 'application/vnd.github+json'};
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

test('the download hands out the Windows build the page names', async ({request}) => {
  const rel = await request.get(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {headers});
  expect(rel.ok(), 'the release list answers').toBeTruthy();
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
  const disposition = dl.headers()['content-disposition'] ?? '';
  expect(disposition, 'the download names the published installer').toContain(asset!.name);
  const total = Number((dl.headers()['content-range'] ?? '').split('/')[1] ?? dl.headers()['content-length'] ?? 0);
  expect(total, `the download is the ${version} installer`).toBe(asset!.size);
});
