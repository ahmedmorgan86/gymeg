import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supabaseServerUrl} from '../app/lib/supabase-server-url.ts';

// 24 December 2026: NEXT_PUBLIC_SUPABASE_URL is https://gymeg.com, so every server-side session
// check left the box, crossed Cloudflare, came back through Caddy into GoTrue on the same machine,
// and billed a Worker invocation for it - about eight thousand a day. The server now has its own
// address for auth; these tests keep the public one out of the server's auth path.

test('the server address wins, and the public one is the fallback', () => {
  assert.equal(
    supabaseServerUrl({GYMEG_SUPABASE_SERVER_URL: 'http://127.0.0.1:8000', NEXT_PUBLIC_SUPABASE_URL: 'https://gymeg.com'}),
    'http://127.0.0.1:8000',
  );
  assert.equal(supabaseServerUrl({NEXT_PUBLIC_SUPABASE_URL: 'https://gymeg.com'}), 'https://gymeg.com', 'nothing set means no behaviour change');
  assert.equal(supabaseServerUrl({GYMEG_SUPABASE_SERVER_URL: '  http://127.0.0.1:8000/  '}), 'http://127.0.0.1:8000', 'trimmed and without a trailing slash');
  assert.equal(supabaseServerUrl({}), null);
  assert.equal(supabaseServerUrl({GYMEG_SUPABASE_SERVER_URL: '   ', NEXT_PUBLIC_SUPABASE_URL: '  '}), null);
});

test('the server address is not a public variable', () => {
  // A NEXT_PUBLIC_ name would be baked into the browser bundle, which is exactly what must not
  // happen: the browser keeps talking to the public domain.
  const helper = readFileSync(new URL('../app/lib/supabase-server-url.ts', import.meta.url), 'utf8');
  assert.match(helper, /GYMEG_SUPABASE_SERVER_URL/);
  assert.doesNotMatch(helper, /NEXT_PUBLIC_GYMEG_SUPABASE_SERVER_URL/);
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(example, /^GYMEG_SUPABASE_SERVER_URL=$/m, 'documented, and empty by default');
});

test('no server file builds an auth URL from the public address', () => {
  const files = ['app/lib/supabase-server-auth.ts', 'app/lib/staff-device-session.ts', 'app/lib/supabase-session-refresh.ts', 'proxy.ts'];
  for (const file of files) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    if (!source.includes('/auth/v1')) continue;
    assert.doesNotMatch(source, /process\.env\.NEXT_PUBLIC_SUPABASE_URL/, `${file} reads the public URL for auth`);
  }
  // The provider and the admin minter read the shared helper; the refresh boundary takes its url
  // from the caller, so the caller is the one that has to use the helper.
  for (const file of ['app/lib/supabase-server-auth.ts', 'app/lib/staff-device-session.ts', 'proxy.ts']) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.match(source, /supabaseServerUrl\(/, `${file} does not use the server address`);
  }
});

test('the refresh boundary is handed the server address, not the public one', () => {
  const proxy = readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
  assert.match(proxy, /planSupabaseSessionRefresh\(\{url,key/, 'the plan still takes a url');
  assert.match(proxy, /const url=supabaseServerUrl\(\)/, 'and that url is the server address');
});
