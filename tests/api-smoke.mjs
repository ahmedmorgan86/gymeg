// Every API route has to answer with a Response. None may answer 500.
//
// The bug this exists for: a route handler that falls off the end of the function returns
// undefined, and Next turns that into a 500 with an empty body and no stack in the response.
// /api/member-photo did exactly that for a week after a refactor dropped the end of its
// handler, and nothing in the suite noticed because no test ever called it.
//
// This is a smoke, not a correctness test: it does not read the body, and it accepts 401, 403,
// 404, 405, 400 and the app's own 503 "database unavailable". It fails on 500 and on a request
// that does not complete, which are the two ways a handler can be structurally broken.
//
// Routes behind a session stop at 401 here, so this catches a broken handler on the paths a
// visitor reaches without one. Run it against a build with a session for the rest.
import {readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const BASE = process.env.SMOKE_BASE || 'http://127.0.0.1:3000';
const ROOT = fileURLToPath(new URL('../app/api/', import.meta.url));
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name === 'route.ts') out.push(path);
  }
  return out;
}

const routes = walk(ROOT).map((file) => '/' + file.slice(ROOT.length).replace(/\/route\.ts$/, '').replace(/\[[^\]]+\]/g, MISSING_ID)).sort();
const results = [];
for (const path of routes) {
  for (const method of ['GET', 'POST']) {
    try {
      const response = await fetch(BASE + path, {
        method,
        headers: method === 'POST' ? {'content-type': 'application/json'} : {},
        body: method === 'POST' ? '{}' : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
      });
      results.push({path, method, status: response.status});
    } catch (error) {
      results.push({path, method, status: 'no-answer', error: String(error).slice(0, 120)});
    }
  }
}

const broken = results.filter((r) => r.status === 500 || r.status === 'no-answer');
const counts = {};
for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
console.log(`${routes.length} routes, ${results.length} requests`);
console.log('answers:', Object.entries(counts).map(([status, n]) => `${status} x${n}`).join(', '));
for (const r of broken) console.log(`BROKEN ${r.method} ${r.path} -> ${r.status}${r.error ? ' ' + r.error : ''}`);
if (broken.length) {
  console.error(`${broken.length} request(s) answered 500 or did not answer. A handler that returns undefined looks exactly like this.`);
  process.exit(1);
}
