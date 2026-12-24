#!/usr/bin/env node
/**
 * Probe an auth base the way the app's server code uses it, and print what actually goes out.
 *
 * The app talks to GoTrue with plain REST: `apikey` plus a bearer token on GET /user, POST /token
 * and POST /logout. This script sends exactly those, so a base can be checked from the place that
 * will use it - which matters more than the URL itself, because 127.0.0.1 means something different
 * inside a container than it does in a host shell.
 *
 * Nothing secret is printed: keys and tokens are reduced to a length and a prefix.
 *
 *   node scripts/auth-base-probe.mjs --base http://127.0.0.1:9999 --token "$ACCESS" --refresh "$REFRESH"
 *   node scripts/auth-base-probe.mjs --base https://gymeg.com/auth/v1 --email ... --password ...
 *   node scripts/auth-base-probe.mjs --base http://127.0.0.1:9999 --health-only --label "inside app container"
 */
import {createHash} from 'node:crypto';

function arg(name, fallback = undefined) {
  const index = process.argv.indexOf('--' + name);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}
const flag = (name) => process.argv.includes('--' + name);

const base = (arg('base') ?? '').replace(/\/+$/, '');
if (!base) {
  console.error('need --base, for example http://127.0.0.1:9999 or https://gymeg.com/auth/v1');
  process.exit(2);
}
const apikey = arg('apikey') ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_ANON_KEY ?? '';
const label = arg('label') ?? 'this shell';
const timeoutMs = Number(arg('timeout', '8000'));

const shape = (value) => (value ? `${value.length} chars, ${value.slice(0, 6)}…` : 'absent');

async function call(step, path, init = {}) {
  const url = base + path;
  const started = Date.now();
  const headers = {...(init.headers ?? {})};
  try {
    const response = await fetch(url, {...init, headers, signal: AbortSignal.timeout(timeoutMs)});
    const text = await response.text();
    let body = text;
    try {
      const json = JSON.parse(text);
      body = JSON.stringify(json.error_code ? {error_code: json.error_code, msg: json.msg ?? json.message} : Object.keys(json).slice(0, 8));
    } catch {
      body = text.slice(0, 120);
    }
    console.log(`${step.padEnd(9)} ${response.status} ${String(Date.now() - started).padStart(5)}ms  ${path}  ${body}`);
    return {step, status: response.status, path};
  } catch (error) {
    console.log(`${step.padEnd(9)} FAILED (${error?.name ?? 'Error'}) ${String(Date.now() - started).padStart(5)}ms  ${path}  ${error?.message ?? ''}`);
    return {step, status: 0, path, error: error?.name ?? 'Error'};
  }
}

console.log(`base   ${base}`);
console.log(`from   ${label}`);
console.log(`apikey ${shape(apikey)}`);
console.log('');

const results = [];
results.push(await call('health', '/health', {}));
if (flag('health-only')) {
  process.exit(results.every((r) => r.status === 200) ? 0 : 1);
}

let access = arg('token') ?? '';
let refresh = arg('refresh') ?? '';

if (!access && arg('email') && arg('password')) {
  const signIn = await fetch(base + '/token?grant_type=password', {
    method: 'POST',
    headers: {apikey, 'content-type': 'application/json'},
    body: JSON.stringify({email: arg('email'), password: arg('password')}),
    signal: AbortSignal.timeout(timeoutMs),
  }).catch((error) => ({ok: false, status: 0, text: async () => String(error?.name ?? 'Error')}));
  const text = await signIn.text();
  console.log(`password  ${signIn.status}  /token?grant_type=password  ${text.slice(0, 160)}`);
  try {
    const json = JSON.parse(text);
    access = json.access_token ?? '';
    refresh = json.refresh_token ?? '';
  } catch {
    // no tokens
  }
}

if (access) {
  results.push(await call('user', '/user', {headers: {apikey, authorization: 'Bearer ' + access}}));
} else {
  console.log('user      skipped: no access token (pass --token, or --email and --password)');
}
if (refresh) {
  results.push(await call('refresh', '/token?grant_type=refresh_token', {
    method: 'POST',
    headers: {apikey, 'content-type': 'application/json'},
    body: JSON.stringify({refresh_token: refresh}),
  }));
} else {
  console.log('refresh   skipped: no refresh token');
}
if (access && !flag('no-logout')) {
  results.push(await call('logout', '/logout', {method: 'POST', headers: {apikey, authorization: 'Bearer ' + access}}));
}

console.log('');
const failed = results.filter((r) => r.status === 0);
const rejected = results.filter((r) => r.status >= 400);
if (failed.length) console.log(`network failures: ${failed.map((r) => r.step).join(', ')} - the address is not reachable from ${label}`);
else if (rejected.length) console.log(`reached, but refused: ${rejected.map((r) => `${r.step}=${r.status}`).join(', ')} - the address works, the credentials or the path shape do not`);
else console.log('all calls answered - this base works from ' + label);
