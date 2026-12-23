import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// 23 December 2026: the sweep crawl failed on the home page with five "Failed to load resource: 503"
// console errors while every other page passed, because a deploy restarted the container two seconds
// earlier (upgrade to 506f5879 at 00:49:37Z, the crawl started 00:47:24Z). The site answered 200 on the
// next request, so the rule is: a page whose only problem is a 5xx on a subresource is retried once,
// and a real console error still fails the run.
const crawl = readFileSync(new URL('./harness/crawl.mjs', import.meta.url), 'utf8');

test('a 5xx on a subresource is retried, not reported as a page defect', () => {
  assert.match(crawl, /const transientOnly = consoleErrors\.length > 0/, 'the retry is about console errors');
  assert.match(crawl, /consoleErrors\.every\(\(text\) => \/status of 5\\d\\d\/\.test\(text\)\)/, 'only 5xx responses count');
  assert.match(crawl, /pageErrors\.length === 0 && failedRequests\.length === 0 && !loadError/, 'nothing else may be wrong with the page');
  assert.match(crawl, /await page\.reload\(\{waitUntil: 'load'\}\)/, 'the retry is one real reload');
});

test('a real console error still fails the run', () => {
  // The predicate is an allow-list of 5xx text, so anything else - a thrown exception, a 404 on a
  // chunk, a failed request - never reaches the retry and keeps failing the page as before.
  const predicate = /consoleErrors\.every\(\(text\) => (\/.*?\/)\.test\(text\)\)/.exec(crawl)?.[1];
  assert.equal(predicate, '/status of 5\\d\\d/', 'the allow-list is 5xx and nothing else');
  assert.match(crawl, /if \(consoleErrors\.length\) problems\.push\(`\$\{consoleErrors\.length\} console error\(s\)`\);/, 'and what survives the retry is still reported');
});
