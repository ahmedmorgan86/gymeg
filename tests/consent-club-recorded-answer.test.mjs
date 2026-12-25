import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// The consent page sends the question back to a member whose club recorded the answer, so the press
// has to be taken on the link the member is holding - the one whose nonce has already been spent.
// The rule this file pins: a spent link is answered with the member's own recorded answer, except
// when the answer on record was recorded by the club, because then the member never answered at all
// (25 December 2026).
//
// zod is stubbed so the file runs where the dependency tree is not installed; the stub validates
// the one body this route accepts and nothing else.
const state = globalThis.__ca = {writes: []};

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return {url: 'data:text/javascript,export{}', shortCircuit: true};
    if (specifier === 'zod') return {url: 'virtual:zod', shortCircuit: true};
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
  load(url, context, next) {
    if (url === 'virtual:zod' || url === 'zod') {
      return {format: 'module', shortCircuit: true, source: `
        const str=()=>({min:()=>str(),max:()=>str()});
        export const z={string:str, boolean:()=>({}), object:(shape)=>({strict:()=>({parse:(value)=>{
          if(!value||typeof value!=='object')throw new Error('invalid');
          const keys=Object.keys(value);
          if(keys.some((k)=>!(k in shape)))throw new Error('unrecognized key');
          if(typeof value.token!=='string'||value.token.length<10||value.token.length>4096)throw new Error('token');
          if(typeof value.enabled!=='boolean')throw new Error('enabled');
          return value;
        }})}), ZodError:class ZodError extends Error{}};
      `};
    }
    if (url.endsWith('/app/lib/server-workspace.ts')) return {format: 'module', shortCircuit: true, source: `
      export const reply=(data,status=200)=>Response.json(data,{status});
      export const sameOrigin=()=>true;
      export const readSpace=async(owner)=>({state:globalThis.__ca.state(owner)});
    `};
    if (url.endsWith('/app/lib/entity-store.ts')) return {format: 'module', shortCircuit: true, source: `
      export const persistSpace=async(owner,current,next)=>{globalThis.__ca.writes.push({owner,next});return true;};
    `};
    if (url.endsWith('/app/lib/consent-link.ts')) return {format: 'module', shortCircuit: true, source: `
      export const newConsentNonce=()=>'nonce-after';
      export const verifyConsentLink=(token)=>globalThis.__ca.payload(token);
    `};
    if (url.endsWith('/app/lib/whatsapp-consent-text.ts')) return {format: 'module', shortCircuit: true, source: `
      export const CONSENT_TEXT_VERSION='v1';
      export const consentText=(lang,first,club)=>lang+'|'+first+'|'+club;
    `};
    if (url.endsWith('/app/lib/whatsapp-consent-hash.ts')) return {format: 'module', shortCircuit: true, source: `
      export const consentTextHash=(text)=>'hash:'+text;
    `};
    return next(url, context);
  }
});

const {POST} = await import('../app/api/consent-link/route.ts');

const member = (whatsapp, extra = {}) => ({id: 'm1', branch: 'main', name: 'كريم علي', phone: '201210237652', whatsapp, consentNonce: 'nonce-live', consentAnsweredNonce: 'nonce-spent', ...extra});

function setup(whatsapp, payload = {owner: 'club-1', branch: 'main', member: 'm1', nonce: 'nonce-spent'}) {
  state.writes.length = 0;
  globalThis.__ca.state = () => ({
    members: [member(whatsapp)],
    branches: [{id: 'main'}],
    settings: {name: 'Morgan Club'},
    events: []
  });
  globalThis.__ca.payload = () => payload;
}

const answer = (token, enabled) => POST(new Request('https://gymeg.test/api/consent-link', {
  method: 'POST',
  headers: {'content-type': 'application/json'},
  body: JSON.stringify({token, enabled})
}));

test('a club-recorded answer is not the member\'s answer: the spent link takes their press', async () => {
  setup({enabled: false, at: '2026-12-24T10:00:00Z', actor: 'staff-user'});
  const response = await answer('token-club-recorded', true);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.enabled, true);
  assert.equal(state.writes.length, 1, 'the answer is written');
  const saved = state.writes[0].next.members[0];
  assert.deepEqual({enabled: saved.whatsapp.enabled, actor: saved.whatsapp.actor, method: saved.whatsapp.method}, {enabled: true, actor: 'member', method: 'page'});
  assert.equal(saved.consentAnsweredNonce, 'nonce-spent', 'the link that answered is remembered, so a refresh still confirms');
  assert.equal(saved.consentNonce, 'nonce-after', 'and the link cannot take a second answer');
  assert.equal(state.writes[0].next.events.at(-1).kind, 'member.whatsapp.consent');
  assert.equal(state.writes[0].next.events.at(-1).detail, 'كريم علي', 'the feed line carries the member\'s name');
});

test('the member\'s own answer keeps one tap, one answer', async () => {
  setup({enabled: false, at: '2026-12-23T10:00:00Z', actor: 'member'});
  const response = await answer('token-member-answered', true);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {ok: true, already: true, enabled: false, at: '2026-12-23T10:00:00Z'});
  assert.equal(state.writes.length, 0, 'nothing is written over the member\'s own answer');
});

test('a revoked link writes nothing and reveals nothing, whatever it presses', async () => {
  setup({enabled: false, at: '2026-12-23T10:00:00Z', actor: 'staff-user'}, {owner: 'club-1', branch: 'main', member: 'm1', nonce: 'nonce-revoked'});
  const response = await answer('token-revoked', true);
  // The page sends a revoked link to the dead-link screen, so the route must not answer it with the
  // member's recorded answer either: the same anonymous 400 a bad token gets, and no `enabled`/`at`
  // in the body for whoever is holding a link the club killed.
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {error: 'unavailable'});
  assert.equal(state.writes.length, 0);
});

test('the live link still writes the member\'s answer', async () => {
  setup({enabled: false, at: '2026-12-23T10:00:00Z', actor: 'staff-user'}, {owner: 'club-1', branch: 'main', member: 'm1', nonce: 'nonce-live'});
  const response = await answer('token-live', true);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0].next.members[0].whatsapp.actor, 'member');
});

test('an unanswered token with a spent nonce is refused the anonymous way', async () => {
  setup(undefined);
  const response = await answer('token-nothing-recorded', true);
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {error: 'unavailable'});
  assert.equal(state.writes.length, 0);
});
