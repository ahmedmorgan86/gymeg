import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

// A fix inside /embed/gymeg-assistant.js only reaches a phone when the URL changes: the file is
// a static asset, so a browser that already has it keeps drawing the old widget for the whole
// cache window. These guards keep the version in the URL and the cache window short.
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('the embed is requested at a URL that changes with the file', () => {
  const component = read('app/public-assistant-embed.tsx');
  assert.match(component, /NEXT_PUBLIC_EMBED_VERSION/, 'the embed URL must carry the embed version');
  assert.match(component, /gymeg-assistant\.js\?v=\$\{version\}/, 'the embed script tag must request the versioned URL');
});

test('the embed version is a hash of the embed file, not a build id', () => {
  const config = read('next.config.ts');
  // The standby VM builds in a container that is handed build.env only, so the build id there is
  // the literal "local" on every build and the served URL never changed (measured on the served
  // page, 15 Dec 01:44). Hashing the file makes the URL change exactly when the file does.
  assert.match(config, /NEXT_PUBLIC_EMBED_VERSION:embedVersion/, 'next.config must expose the embed version to the client bundle');
  assert.match(config, /createHash\('sha256'\)\.update\(readFileSync\(join\(process\.cwd\(\),'public\/embed\/gymeg-assistant\.js'\)\)\)/, 'the embed version must be a hash of the embed file itself');
  const file = read('public/embed/gymeg-assistant.js');
  const version = createHash('sha256').update(file).digest('hex').slice(0, 12);
  assert.match(version, /^[0-9a-f]{12}$/, 'the version must be a short hex digest');
  assert.notEqual(version, 'local', 'the version must never be the build id fallback');
});

test('/embed/ is not cached for hours', () => {
  const config = read('next.config.ts');
  assert.match(config, /source:'\/embed\/:path\*',headers:\[\{key:'Cache-Control',value:'public, max-age=60, must-revalidate'\}\]/, 'the embed must be served with a short max-age and revalidation');
});
