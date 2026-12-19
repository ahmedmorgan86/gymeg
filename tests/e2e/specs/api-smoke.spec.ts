import {test, expect} from '@playwright/test';
import {readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';

// The signed-in half of the route smoke. The unsigned script (tests/api-smoke.mjs) runs against
// the pull request build and stops at 401 on anything behind a session; this one signs in as the
// demo club owner first, so the code past the auth check actually runs - which is where
// /api/member-photo was broken: a refactor dropped the end of its handler and every request fell
// off the function into a 500 with an empty body.
//
// It judges structure only: no body is read, and 401, 403, 404, 405, 400 and the app's own 503
// are all acceptable answers. Only a 500, or a request that never completes, fails.
const MISSING_ID = '00000000-0000-4000-8000-000000000000';

function routes(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) routes(path, out);
    else if (name === 'route.ts') out.push('/' + path.slice('app/api'.length).replace(/\/route\.ts$/, '').replace(/\[[^\]]+\]/g, MISSING_ID));
  }
  return out;
}

test('no API route answers 500 for a signed-in club', async ({page}) => {
  test.skip(!process.env.E2E_DEMO_EMAIL || !process.env.E2E_DEMO_PASSWORD, 'no demo account configured');
  test.setTimeout(15 * 60);

  await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
  await page.locator('input[name=email]').first().fill(process.env.E2E_DEMO_EMAIL!);
  await page.locator('input[name=password]').first().fill(process.env.E2E_DEMO_PASSWORD!);
  await page.locator('button.primary').first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), {timeout: 60_000});

  // A real member id makes the id-taking routes reach their own lookup instead of their guard.
  const packet = await (await page.request.get('/api/workspace')).json().catch(() => null);
  const memberId: string | null = packet?.state?.members?.[0]?.id ?? null;

  const list = routes('app/api').sort();
  const broken: string[] = [];
  for (const route of list) {
    for (const method of ['GET', 'POST'] as const) {
      const path = memberId ? route.replace(MISSING_ID, memberId) : route;
      const response = await page.request.fetch(path, {method, data: method === 'POST' ? {} : undefined, failOnStatusCode: false, timeout: 30_000}).catch(() => null);
      if (!response) broken.push(`${method} ${path} did not answer`);
      else if (response.status() === 500) broken.push(`${method} ${path} answered 500`);
    }
  }
  expect(broken, `routes that answered 500 or not at all:\n${broken.join('\n')}`).toEqual([]);
});
