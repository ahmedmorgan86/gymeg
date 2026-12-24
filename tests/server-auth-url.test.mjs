import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {supabaseAuthBase} from '../app/lib/supabase-server-url.ts';

// 24 December 2026: NEXT_PUBLIC_SUPABASE_URL is https://gymeg.com, so every server-side session
// check left the box, crossed Cloudflare, came back through Caddy into GoTrue on the same machine,
// and billed a Worker invocation for it.
//
// The first attempt assumed an internal address that serves the same `/auth/v1/...` paths. It does
// not: nothing listens on Supabase's gateway port here, GoTrue itself is on 127.0.0.1:9999, and
// Caddy's public route strips `/auth/v1` before GoTrue sees it - so `127.0.0.1:9999/auth/v1/user`
// is a 404. The variable therefore carries the auth base itself, which is `/auth/v1` on the public
// project URL and GoTrue's own base on the box. No second proxy is needed.

test('the local auth base wins, and the public project URL is the fallback', () => {
  assert.equal(
    supabaseAuthBase({GYMEG_SUPABASE_AUTH_URL: 'http://127.0.0.1:9999', NEXT_PUBLIC_SUPABASE_URL: 'https://gymeg.com'}),
    'http://127.0.0.1:9999',
    'the local base is used as written: GoTrue expects its paths without the /auth/v1 prefix',
  );
  assert.equal(
    supabaseAuthBase({NEXT_PUBLIC_SUPABASE_URL: 'https://gymeg.com'}),
    'https://gymeg.com/auth/v1',
    'nothing set means the public path shape, so no behaviour change',
  );
  assert.equal(supabaseAuthBase({GYMEG_SUPABASE_AUTH_URL: '  http://127.0.0.1:9999/  '}), 'http://127.0.0.1:9999');
  assert.equal(supabaseAuthBase({NEXT_PUBLIC_SUPABASE_URL: 'https://gymeg.com/'}), 'https://gymeg.com/auth/v1');
  assert.equal(supabaseAuthBase({}), null);
  assert.equal(supabaseAuthBase({GYMEG_SUPABASE_AUTH_URL: '  ', NEXT_PUBLIC_SUPABASE_URL: ' '}), null);
});

test('no server file composes the auth path prefix itself', () => {
  // Exactly one place decides where GoTrue lives. If a call site appends '/auth/v1' on its own, the
  // local address cannot work at all - which is the bug this test was written after.
  const files = ['app/lib/supabase-server-auth.ts', 'app/lib/staff-device-session.ts', 'app/lib/supabase-session-refresh.ts', 'proxy.ts'];
  for (const file of files) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /['"`]\/auth\/v1/, `${file} appends the auth prefix itself`);
    assert.doesNotMatch(source, /process\.env\.NEXT_PUBLIC_SUPABASE_URL/, `${file} reads the public URL for auth`);
  }
  for (const file of ['app/lib/supabase-server-auth.ts', 'app/lib/staff-device-session.ts', 'proxy.ts']) {
    const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.match(source, /supabaseAuthBase\(/, `${file} does not use the auth base`);
  }
});

test('the refresh boundary is handed the base, and asks for the token path', () => {
  const proxy = readFileSync(new URL('../proxy.ts', import.meta.url), 'utf8');
  assert.match(proxy, /const url=supabaseAuthBase\(\)/, 'the boundary takes the auth base');
  assert.match(proxy, /planSupabaseSessionRefresh\(\{url,key/, 'and passes it on');
  const refresh = readFileSync(new URL('../app/lib/supabase-session-refresh.ts', import.meta.url), 'utf8');
  assert.match(refresh, /\+ '\/token\?grant_type=refresh_token'/, 'the refresh call hangs off the base');
});

test('the variable is server-only and documented empty', () => {
  const helper = readFileSync(new URL('../app/lib/supabase-server-url.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(helper, /NEXT_PUBLIC_GYMEG_SUPABASE_AUTH_URL/, 'it must never reach a browser bundle');
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.match(example, /^GYMEG_SUPABASE_AUTH_URL=$/m);
});

test('the code says why the variable must stay unset', () => {
  // The 24 December attempt cost a live sign-in for two minutes. The reason has to be readable in
  // the file, not only in a chat log, so the next person does not try it again.
  const helper = readFileSync(new URL('../app/lib/supabase-server-url.ts', import.meta.url), 'utf8');
  assert.match(helper, /NOT SET IN ANY ENVIRONMENT TODAY/, 'the decision is written down');
  assert.match(helper, /container on the docker bridge/, 'with the reason');
  assert.match(helper, /503 with code FETCH/, 'and what the failure looked like');
});
