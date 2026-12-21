import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const workflows = readdirSync(new URL('.github/workflows', root)).filter((name) => name.endsWith('.yml'));

test('no workflow downloads a browser at run time; the shared action owns it', () => {
  for (const name of workflows) {
    const source = read('.github/workflows/' + name);
    assert.doesNotMatch(source, /playwright install/, `${name} must not install a browser itself`);
  }
});

test('every workflow that runs a browser suite takes it from the shared action', () => {
  const suites = workflows.filter((name) => /npm run (browser|crawl)/.test(read('.github/workflows/' + name)));
  // The set is exact on purpose. The suite used to run twice, in Application quality and in Test
  // harness, which is how the same spec passed in one copy and stalled or was cancelled in the
  // other (2026-12-17). Application quality now consumes the harness result through its
  // harness-gate job instead of re-running it, so a third workflow appearing here again is a
  // decision someone has to make deliberately, not a count that drifts.
  // The crawl moved into crawl-pass.yml, the reusable pass that both cadences call: the smoke and
  // the full sweep are now two thin workflows that each hand their own page set to it, instead of
  // one job reading its page set back out of a cron string that had already drifted.
  assert.deepEqual(suites.sort(), ['crawl-pass.yml', 'test-harness.yml'], 'the browser suites are the crawl and the harness, once each');
  for (const name of suites) {
    assert.match(read('.github/workflows/' + name), /uses: \.\/\.github\/actions\/playwright-browser/, `${name} uses the shared action`);
  }
});

test('Application quality consumes the harness result instead of re-running the browser suite', () => {
  const quality = read('.github/workflows/quality.yml');
  assert.doesNotMatch(quality, /npm run browser/, 'the browser suite does not run a second time here');
  assert.match(quality, /harness-gate:/, 'the workflow reports the harness result as its own job');
  assert.match(quality, /actions\/workflows\/test-harness\.yml\/runs/, 'it reads the Test harness runs for this commit');
});

test('the merge gate takes its browser from the shared action', () => {
  const gate = read('.github/workflows/merge-gate.yml');
  assert.match(gate, /uses: \.\/\.github\/actions\/playwright-browser/, 'the required browser check uses the shared action');
});

test('the shared action runs on the runner Chrome and retries only when it is missing', () => {
  const action = read('.github/actions/playwright-browser/action.yml');
  assert.match(action, /E2E_CHANNEL=chrome/, 'it runs the suite on the Chrome already on the runner');
  assert.match(action, /for attempt in 1 2 3/, 'a runner without Chrome retries the install');
  assert.doesNotMatch(action, /actions\/cache/, 'it restores no cache, so a pull request cannot poison one');
  const harness = read('tests/harness/ovl.mjs') + read('tests/harness/crawl.mjs');
  assert.match(harness, /channel: process\.env\.E2E_CHANNEL/, 'the harness honours the same channel');
});
