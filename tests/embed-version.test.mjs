import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// A fix inside /embed/gymeg-assistant.js only reaches a phone when the URL changes: the file is
// a static asset, so a browser that already has it keeps drawing the old widget for the whole
// cache window. These guards keep the version in the URL and the cache window short.
const root = new URL('..', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

test('the embed is requested at a URL that changes with the build', () => {
  const component = read('app/public-assistant-embed.tsx');
  assert.match(component, /NEXT_PUBLIC_BUILD_ID/, 'the embed URL must carry the build id');
  assert.match(component, /gymeg-assistant\.js\?v=\$\{version\}/, 'the embed script tag must request the versioned URL');
});

test('the build id is inlined by the build, and /embed/ is not cached for hours', () => {
  const config = read('next.config.ts');
  assert.match(config, /env:\{NEXT_PUBLIC_BUILD_ID:buildId\}/, 'next.config must expose the build id to the client bundle');
  assert.match(config, /source:'\/embed\/:path\*',headers:\[\{key:'Cache-Control',value:'public, max-age=60, must-revalidate'\}\]/, 'the embed must be served with a short max-age and revalidation');
});
