import {test} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

// The uptime alert reaches the owner's phone. A caller that loses its state field must never be
// able to page them: on 17 Dec 2026 a body with no state fell through to the "not responding"
// branch and sent a false outage. Anything that is not one of the known states is a 400 and no
// message at all.
const seen = globalThis.__uptime = {queries: [], health: [], woken: 0};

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
    if (url.endsWith('/app/lib/database.ts')) return {format: 'module', shortCircuit: true, source: `
      export const getPool=()=>({connect:async()=>({query:async(sql,params)=>{globalThis.__uptime.queries.push(String(sql).slice(0,40));return {rows:[]};},release(){}})});
      export const withScope=async()=>({rows:[]});
    `};
    if (url.endsWith('/app/lib/server-workspace.ts')) return {format: 'module', shortCircuit: true, source: 'export const reply=(data,status=200)=>Response.json(data,{status});export const sameOrigin=()=>true;'};
    if (url.endsWith('/app/lib/cron-auth.ts')) return {format: 'module', shortCircuit: true, source: 'export const cronAuthorized=async()=>true;'};
    if (url.endsWith('/app/lib/service-incidents.ts')) return {format: 'module', shortCircuit: true, source: 'export const recordHealth=async(kind,detail)=>{globalThis.__uptime.health.push({kind,detail});};'};
    if (url.endsWith('/app/lib/wppconnect.ts')) return {format: 'module', shortCircuit: true, source: 'export const wakeWppWorker=async()=>{globalThis.__uptime.woken++;};'};
    return next(url, context);
  }
});

const {POST} = await import('../app/api/internal/uptime-alert/route.ts');
const call = (body) => POST(new Request('https://gymeg.test/api/internal/uptime-alert', {
  method: 'POST', headers: {'content-type': 'application/json'},
  body: typeof body === 'string' ? body : JSON.stringify(body),
}));

test('a body with no usable state is refused, and pages nobody', async () => {
  for (const body of [{}, {state: null}, {state: ''}, {state: 'unknown'}, {state: 'DOWN'}, {state: 42}, {seconds: 12}, '']) {
    seen.queries.length = 0; seen.health.length = 0; seen.woken = 0;
    const response = await call(body);
    assert.equal(response.status, 400, `${JSON.stringify(body)} must be a 400, not an alert`);
    assert.equal(seen.health.length, 0, 'a refused body must not record a health incident');
    assert.equal(seen.queries.length, 0, 'a refused body must not reach the outbox');
    assert.equal(seen.woken, 0, 'a refused body must not wake the sender');
  }
});

test('malformed JSON is a 400 too, not an outage', async () => {
  seen.queries.length = 0; seen.health.length = 0;
  const response = await call('{not json');
  assert.equal(response.status, 400);
  assert.equal(seen.queries.length, 0);
});

test('a known state still goes through, so the guard is not just refusing everything', async () => {
  for (const state of ['down', 'slow', 'test', 'mirror']) {
    seen.queries.length = 0; seen.health.length = 0;
    const response = await call({state, seconds: 12, minutes: 5});
    assert.equal(response.status, 200, `${state} is a known state`);
    assert.ok(seen.queries.some((q) => /BEGIN/.test(q)), `${state} reaches the outbox transaction`);
  }
});
