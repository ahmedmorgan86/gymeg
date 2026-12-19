import {test, expect} from '@playwright/test';
import {readdirSync, statSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

// The signed-in half of the route smoke. The unsigned script (tests/api-smoke.mjs) runs against
// the pull request build and stops at 401 on anything behind a session; this one signs in as the
// demo club owner first, so the code past the auth check actually runs - which is where
// /api/member-photo was broken: a refactor dropped the end of its handler and every request fell
// off the function into a 500 with an empty body.
//
// Two details make the difference between reaching that code and stopping at a guard, and both
// were found by running this against the live build while the bug was still there:
//   - the club's own tenant has to be on the request, as ?owner= and as X-GymOS-Tenant, or the
//     tenant check answers 404 before the lookup;
//   - a real member id has to be on the query, or the id guard answers 400 before the lookup.
// With both, /api/member-photo answered 500 and appeared in this list; without them it looked
// healthy. Every route gets both, and a route that ignores them is unaffected.
//
// It judges structure only: no body is read, and 3xx, 400, 401, 403, 404, 405 and the app's own
// 503 are all acceptable answers. Only a 500, or a request that never completes, fails.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

function routes(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) routes(path, out);
    else if (name === 'route.ts') out.push('/api' + path.slice(dir.length).replace(/\/route\.ts$/, '').replace(/\[[^\]]+\]/g, MISSING_ID));
  }
  return out;
}

test('no API route answers 500 for a signed-in club', async ({page}) => {
  test.skip(!process.env.E2E_DEMO_EMAIL || !process.env.E2E_DEMO_PASSWORD, 'no demo account configured');
  // 20 minutes, in milliseconds. This read 20 * 60, which is 1200 ms, so the whole signed-in
  // sweep gave itself 1.2 seconds and failed on any sign-in that took longer than that.
  test.setTimeout(20 * 60 * 1000);

  await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
  await page.locator('input[name=email]').first().fill(process.env.E2E_DEMO_EMAIL!);
  await page.locator('input[name=password]').first().fill(process.env.E2E_DEMO_PASSWORD!);
  await page.locator('button.primary').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), {timeout: 60_000});

  const packet = await (await page.request.get('/api/workspace')).json().catch(() => null);
  const tenant: string | null = packet?.owner ?? null;
  const memberId: string | null = (packet?.state?.members ?? []).find((m: {photo?: string}) => m.photo)?.id ?? packet?.state?.members?.[0]?.id ?? null;
  expect(tenant, 'the signed-in club has to have a tenant id').toBeTruthy();

  // Resolved from this file, not the working directory: the live job runs Playwright from
  // tests/e2e, where a bare 'app/api' does not exist, so the sweep threw ENOENT before it made a
  // single request. The job only runs on the nightly schedule and manual dispatch, which is why a
  // pull request never saw it.
  const list = routes(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'app', 'api')).sort();
  const broken: string[] = [];
  for (const route of list) {
    for (const method of ['GET', 'POST'] as const) {
      const query = `owner=${encodeURIComponent(tenant!)}${memberId ? `&id=${encodeURIComponent(memberId)}` : ''}`;
      const path = `${route}${route.includes('?') ? '&' : '?'}${query}`;
      const response = await page.request
        .fetch(path, {method, data: method === 'POST' ? {} : undefined, headers: {'X-GymOS-Tenant': tenant!}, failOnStatusCode: false, maxRedirects: 0, timeout: 30_000})
        .catch(() => null);
      if (!response) broken.push(`${method} ${route} did not answer`);
      else if (response.status() === 500) broken.push(`${method} ${route} answered 500`);
    }
  }
  expect(broken, `routes that answered 500 or not at all:\n${broken.join('\n')}`).toEqual([]);
});
