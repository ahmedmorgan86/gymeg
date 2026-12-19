import {test, beforeEach, after} from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,export{}', shortCircuit: true };
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier)) return next(specifier + '.ts', context);
      throw error;
    }
  },
  load(url, context, next) {
    if (url.endsWith('/app/lib/database.ts')) return { format: 'module', shortCircuit: true, source: `
      export const getPool=()=>({
        query:async(sql,params)=>{globalThis.__cronQueries.push({sql,params});return {rows:[{valid:globalThis.__cronDbValid===true}]};},
        connect:async()=>({query:async()=>({rows:[]}),release(){}})
      });
      export const withScope=async(_owner,fn)=>fn({query:async()=>({rows:[]})});
    ` };
    if (url.endsWith('/app/lib/server-workspace.ts')) return { format: 'module', shortCircuit: true, source: 'export const reply=(data,status=200)=>Response.json(data,{status});export const readSpace=async()=>({state:{}});export const readSpaceSlice=(...a)=>readSpace(...a),readSpaceMeta=(...a)=>readSpace(...a),readMemberSpace=(...a)=>readSpace(...a),readSpaceForPacket=async(...a)=>({current:await readSpace(...a),photoVersions:undefined}),readRevision=async(...a)=>(await readSpace(...a)).revision;' };
    if (url.endsWith('/app/lib/whatsapp-server.ts')) return { format: 'module', shortCircuit: true, source: 'export const runWhatsApp=async()=>({sent:0});' };
    return next(url, context);
  }
});

const {GET, POST} = await import('../app/api/cron/whatsapp/route.ts');

const previousSecret = process.env.CRON_SECRET;
const previousWorkerSecret = process.env.GYMEG_WPP_WORKER_SECRET;
after(() => {
  if (previousSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = previousSecret;
  if (previousWorkerSecret === undefined) delete process.env.GYMEG_WPP_WORKER_SECRET;
  else process.env.GYMEG_WPP_WORKER_SECRET = previousWorkerSecret;
});

beforeEach(() => {
  process.env.CRON_SECRET = 'vercel-cron-secret-0123456789';
  globalThis.__cronQueries = [];
  globalThis.__cronDbValid = false;
});

function cronRequest(token) {
  const headers = token === undefined ? {} : {authorization: `Bearer ${token}`};
  return new Request('https://gym.example/api/cron/whatsapp', {headers});
}

test('B07: the WhatsApp worker has one trigger, the VM fallback, and no platform schedule', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  // Two triggers on the same day is a duplicate-send risk on real members, so the
  // platform schedule is gone and the VM at 20:00 UTC is the only caller.
  const entry = Object.values(config.schedules ?? {}).find(item => item.path === '/api/cron/whatsapp');
  assert.equal(entry, undefined, 'vercel.json must not schedule /api/cron/whatsapp');
  assert.ok(!config.crons, 'crons and schedules must not coexist or the route runs twice');
  const guard = await readFile(new URL('../deploy/gymeg-whatsapp-cron.sh', import.meta.url), 'utf8');
  assert.match(guard, /cron: 0 20 \* \* \* root/, 'the one trigger is the VM cron at 20:00 UTC');
});

test('B07: unauthenticated and wrong-secret cron calls are rejected without a DB lookup', async () => {
  for (const request of [cronRequest(undefined), cronRequest('wrong-secret-value-1234567890')]) {
    const response = await GET(request);
    assert.equal(response.status, 403);
    assert.deepEqual(await response.json(), {error: 'forbidden'});
  }
  assert.equal(globalThis.__cronQueries.length, 0);
});

test('B07: the configured CRON_SECRET authorizes the Vercel invocation', async () => {
  const response = await GET(cronRequest('vercel-cron-secret-0123456789'));
  assert.equal(response.status, 200);
  // The body names the clubs the tick read as well, so a quiet run is provable.
  assert.deepEqual(await response.json(), {checked: 0, sent: 0, skipped: {noConsent: 0, phone: 0}});
});

test('B07: the legacy Vault-validated token still authorizes the disabled pg_cron path', async () => {
  globalThis.__cronDbValid = true;
  const response = await GET(cronRequest('a'.repeat(64)));
  assert.equal(response.status, 200);
  // The run also writes its execution trace, so assert on the validation query
  // rather than on the total query count.
  assert.ok(
    globalThis.__cronQueries.some(query => /messaging_cron_valid/.test(query.sql)),
    'the legacy token is validated against the database',
  );
});

// The Cloudflare failover worker fires this job because GitHub's scheduler does not keep
// a 30-minute cadence. Its secret is accepted on POST with the caller header and nowhere
// else, so a leaked worker secret cannot be replayed against the Vercel cron path.
test('B07: the worker secret authorizes POST with the caller header, and records the caller', async () => {
  process.env.GYMEG_WPP_WORKER_SECRET = 'worker-shared-secret-0123456789';
  const response = await POST(new Request('https://gym.example/api/cron/whatsapp', {
    method: 'POST',
    headers: {authorization: 'Bearer worker-shared-secret-0123456789', 'x-gymeg-caller': 'worker'},
  }));
  assert.equal(response.status, 200);
  const start = globalThis.__cronQueries.find(query => /INSERT INTO gymos\.messaging_cron_runs/.test(query.sql));
  assert.ok(start, 'the run leaves a trace');
  assert.equal(start.params[1], 'worker', 'the heartbeat names the worker as the caller');
});

test('B07: the worker secret is refused without the caller header, on GET, and when unset', async () => {
  process.env.GYMEG_WPP_WORKER_SECRET = 'worker-shared-secret-0123456789';
  const noHeader = await POST(new Request('https://gym.example/api/cron/whatsapp', {
    method: 'POST', headers: {authorization: 'Bearer worker-shared-secret-0123456789'},
  }));
  assert.equal(noHeader.status, 403, 'the header is part of the credential');
  const onGet = await GET(cronRequest('worker-shared-secret-0123456789'));
  assert.equal(onGet.status, 403, 'GET keeps requiring CRON_SECRET');
  delete process.env.GYMEG_WPP_WORKER_SECRET;
  const unset = await POST(new Request('https://gym.example/api/cron/whatsapp', {
    method: 'POST',
    headers: {authorization: 'Bearer worker-shared-secret-0123456789', 'x-gymeg-caller': 'worker'},
  }));
  assert.equal(unset.status, 403, 'no shared secret configured means no worker path at all');
});

test('B07: cron handler never logs the shared secret', async () => {
  const source = await readFile(new URL('../app/api/cron/whatsapp/route.ts', import.meta.url), 'utf8');
  assert.match(source, /CRON_SECRET/);
  assert.doesNotMatch(source, /console\.(log|info|warn|error)/);
});
