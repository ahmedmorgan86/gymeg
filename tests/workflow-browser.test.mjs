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

test('every workflow that runs a browser suite uses the shared action', () => {
  for (const name of workflows) {
    const source = read('.github/workflows/' + name);
    if (!/npm run (browser|test:public|test:app|browser:update)/.test(source)) continue;
    assert.match(source, /uses: \.\/\.github\/actions\/playwright-browser/, `${name} gets its browser from the shared action`);
  }
});

test('the shared action prefers the runner Chrome, caches Chromium and retries the download', () => {
  const action = read('.github/actions/playwright-browser/action.yml');
  assert.match(action, /E2E_CHANNEL=chrome/, 'it runs the suite on the Chrome already on the runner');
  assert.match(action, /actions\/cache@v4/, 'the Chromium fallback is cached');
  assert.match(action, /for attempt in 1 2 3/, 'the cold-cache download is retried');
  assert.match(action, /chromium keeps Playwright/, 'a suite that launches Chromium directly can ask for it');
});
