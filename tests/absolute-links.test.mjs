import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';

// A link the browser follows must be built on the public origin. Behind the proxy the request
// arrives on the app's internal bind address, so url.origin or a raw host header produces
// http://0.0.0.0:3000/... — a link that reaches nobody. That is exactly how the member consent
// link shipped: signed correctly, pointing at an address no phone can open. This walk keeps the
// pattern out of every route file.
const root = new URL('../app/', import.meta.url).pathname;
const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx?$/.test(path)) files.push(path);
  }
};
walk(root);

const read = (path) => readFileSync(path, 'utf8');
const offenders = [];
for (const path of files) {
  const source = read(path);
  const name = path.slice(root.length);
  // The origin helpers own these reads. Three more are checked and safe, each for a reason that
  // would not survive a copy: auth-flow-origin normalises a configured environment value,
  // shadow.ts carries a stored settings origin for its self-check, and platform-card-checkout
  // compares the Paymob URL it was handed against the provider's own origin in the browser.
  const allowed = new Set(['lib/public-origin.ts', 'lib/request-origin.ts', 'lib/seo.ts', 'lib/auth-flow-origin.ts', 'lib/shadow.ts', 'platform-card-checkout.tsx']);
  const ownsOrigin = allowed.has(name);
  if (!ownsOrigin && /\burl\.origin\b/.test(source) && !/^app\//.test(name)) offenders.push([name, 'url.origin']);
  if (!ownsOrigin && /\.origin\}\$\{|origin\}\$\{/.test(source)) offenders.push([name, 'origin in a template']);
}

test('no file builds an absolute link from the request origin', () => {
  assert.deepEqual(offenders, [], `these files take an origin from the request: ${JSON.stringify(offenders)}`);
});

test('the consent link is built on the public origin', () => {
  const source = read(join(root, 'api/member-consent-link/route.ts'));
  assert.match(source, /publicOrigin\(request\)/);
  assert.doesNotMatch(source, /link\(url\.origin/);
});
