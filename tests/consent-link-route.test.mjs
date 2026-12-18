import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// The manager's consent link is how a club collects consent at all. When it fails, the cause has
// to reach the log and the caller has to see a plain internal error, not "unavailable" — the
// first version swallowed the reason and the button simply did nothing.
const state = globalThis.__cl = {logged: []};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return {url: 'data:text/javascript,export{}', shortCircuit: true};
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
  load(url, context, next) {
    if (url.endsWith('/app/lib/server-workspace.ts')) return {format: 'module', shortCircuit: true, source: `
      export const reply=(data,status=200)=>Response.json(data,{status});
      export const sameOrigin=()=>true;
      export const context=async()=>({owner:'club-1',role:'owner',branches:['main']});
      export const administrator=async()=>true;
      export const readSpace=async()=>{ if (globalThis.__cl.failRead) throw new Error('space read exploded'); return {state:{members:[{id:'m1',branch:'main',name:'Member'}],branches:[{id:'main'}]}}; };
    `};
    if (url.endsWith('/app/lib/entity-store.ts')) return {format: 'module', shortCircuit: true, source: 'export const persistSpace=async()=>true;'};
    if (url.endsWith('/app/lib/consent-link.ts')) return {format: 'module', shortCircuit: true, source: `
      export const consentLinkPath=(t)=>'/consent/'+t;
      export const newConsentNonce=()=>'nonce-1';
      export const signConsentLink=()=>'token-1';
    `};
    if (url.endsWith('/app/lib/public-origin.ts')) return {format: 'module', shortCircuit: true, source: 'export const publicOrigin=()=>"https://gymeg.com";'};
    if (url.endsWith('qrcode') || url.includes('/qrcode/')) return {format: 'module', shortCircuit: true, source: `
      export default { toDataURL: async () => { if (globalThis.__cl.failQr) throw new Error('qr encoder missing'); return 'data:image/png;base64,AAA'; } };
    `};
    return next(url, context);
  }
});

const originalError = console.error;
const capture = () => { console.error = (...args) => { state.logged.push(args); }; };

const {GET} = await import('../app/api/member-consent-link/route.ts');
const get = () => GET(new Request('https://gymeg.test/api/member-consent-link?memberId=m1&branch=main'));

test('the link is minted when everything works', async () => {
  state.logged.length = 0;
  capture();
  const response = await get();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.url, 'https://gymeg.com/consent/token-1', 'the link is built on the public origin, not the internal address the request arrived on');
  assert.equal(body.qr, 'data:image/png;base64,AAA');
});

test('a failure is a 500 that says internal, and the cause reaches the log', async () => {
  globalThis.__cl.failRead = true;
  state.logged.length = 0;
  capture();
  const response = await get();
  globalThis.__cl.failRead = false;
  assert.equal(response.status, 500);
  assert.deepEqual(await response.json(), {error: 'internal'});
  const entry = state.logged.find(([tag]) => tag === 'member_consent_link_failed');
  assert.ok(entry, 'the failure is logged under its own name: ' + JSON.stringify(state.logged.map(a => String(a[0])).slice(0,3)));
  assert.equal(entry[1].method, 'GET');
  assert.match(entry[1].message, /space read exploded/);
  assert.ok(entry[1].stack.length > 0, 'the log carries the top of the stack');
});

test('a QR failure is logged too, so the encoder is not a silent dead end', async () => {
  globalThis.__cl.failQr = true;
  state.logged.length = 0;
  capture();
  const response = await get();
  globalThis.__cl.failQr = false;
  assert.equal(response.status, 500);
  const entry = state.logged.find(([tag]) => tag === 'member_consent_link_failed');
  assert.match(entry[1].message, /qr encoder missing/);
});

console.error = originalError;
