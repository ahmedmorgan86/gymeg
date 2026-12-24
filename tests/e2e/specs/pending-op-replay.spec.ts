import {test, expect, type Page} from '@playwright/test';

// A queued cash payment keeps its requestId across a reload, so retrying it is the same write.
//
// The server dedupes on user id + requestId (app/api/workspace/route.ts): the same operation under
// the same id is answered "replay" and applies nothing, a different operation under the same id is
// refused 409. The client used to mint that id in memory only, so a reload - or the same operation
// retried after a different staff member signed in on the device - produced a new id and the server
// saw a genuine second write. A cash payment could be taken twice. app/lib/pending-op.ts now keeps
// the id in localStorage under gymos.pending-op:<owner>, and app/workspace.tsx restores it on load.
//
// This spec proves that wiring end to end, and it has to run where a real workspace exists: the
// pull request build has no database, so every write there is refused before it reaches the code
// under test. It therefore runs with the signed-in half of the suite, against a served app with a
// demo club, and skips when the demo credentials are absent.
//
// The assertion that matters most is the request log, not the row count. Two rows also appear if
// the retry never reached the server at all; the log is what shows the retry carried the same id
// instead of minting a new one.
//
// It writes to the club it runs against: two collections of 12.34, voided again in a finally block
// so a failure part-way through still leaves the ledger as it found it. Voided rows stay in the
// history on purpose - deleting them would hide what the run did.

const email = process.env.E2E_DEMO_EMAIL;
const password = process.env.E2E_DEMO_PASSWORD;
const missing = !email || !password;

// Small, fixed, and unlikely to collide with a real collection in a demo club.
const AMOUNT = '12.34';
const MINOR = 1234;
const REASON = 'e2e: pending-op replay spec teardown';

type Post = {requestId: string; operation: string};

type Payment = {id: string; member: string; minor: number; method: string; voided: boolean; branch: string};

type Packet = {
  owner?: string;
  revision?: number;
  state?: {
    members?: {id: string; archived?: boolean; branch?: string}[];
    payments?: Payment[];
  };
};

async function signIn(page: Page) {
  await page.goto('/sign-in', {waitUntil: 'domcontentloaded'});
  await page.locator('input[name="email"]').first().fill(email!);
  await page.locator('input[name="password"]').first().fill(password!);
  await page.getByRole('button', {name: /تسجيل الدخول|Sign in/i}).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), {timeout: 60_000});
  // The club list is the first screen after sign-in; open the demo club if it is offered.
  const openClub = page.getByRole('link', {name: /فتح|دخول|Open|Enter/i}).first();
  if (await openClub.count()) {
    await openClub.click();
    await page.waitForLoadState('domcontentloaded');
  }
}

async function openCollections(page: Page) {
  // The console is client-side; "Collections" is a navigation item, not an address. It renders as a
  // button in the rail and as a link in the mobile menu, so both are tried before giving up.
  const exact = /^\s*(التحصيل|Collections)\s*$/;
  for (const candidate of [
    page.getByRole('button', {name: exact}).first(),
    page.getByRole('link', {name: exact}).first(),
    page.getByRole('button', {name: /التحصيل|Collections/i}).first(),
    page.getByRole('link', {name: /التحصيل|Collections/i}).first(),
  ]) {
    if (await candidate.count()) {
      await candidate.click();
      break;
    }
  }
  await expect(page.getByRole('button', {name: /تسجيل تحصيل|Record collection/i}).first()).toBeVisible({timeout: 30_000});
}

/** Record one cash collection for this member through the form a receptionist uses. */
async function recordCash(page: Page, memberId: string) {
  await page.getByRole('button', {name: /تسجيل تحصيل|Record collection/i}).first().click();
  const form = page.locator('form').filter({has: page.locator('input[name="amount"]')}).first();
  await expect(form).toBeVisible({timeout: 20_000});
  await form.locator('select[name="member"]').selectOption(memberId);
  await form.locator('input[name="amount"]').fill(AMOUNT);
  await form.locator('select[name="method"]').selectOption('cash');
  // The modal's submit is a plain button inside the form (there is no type="submit" anywhere in the
  // console), so it is found by its words and falls back to the last button in the form.
  const named = form.getByRole('button', {name: /حفظ|تسجيل|اعتماد|تأكيد|Save|Record|Confirm/i}).first();
  if (await named.count()) await named.click();
  else await form.locator('button').last().click();
}

async function packet(page: Page): Promise<Packet> {
  const response = await page.request.get('/api/workspace');
  expect(response.ok(), 'GET /api/workspace has to answer for a signed-in club').toBeTruthy();
  return (await response.json()) as Packet;
}

/** The collections this spec could have created: the fixed amount, on this member, not voided. */
function createdByThisSpec(packet: Packet, memberId: string): Payment[] {
  return (packet.state?.payments ?? []).filter((p) => p.member === memberId && p.minor === MINOR && !p.voided);
}

test.describe('a queued collection survives a reload with its requestId', () => {
  test.skip(missing, 'Needs E2E_DEMO_EMAIL and E2E_DEMO_PASSWORD for a demo club owner.');

  test('the retry after a lost response is one payment, not two', async ({page}): Promise<void> => {
    test.setTimeout(10 * 60 * 1000);

    const posts: Post[] = [];
    page.on('request', (request) => {
      if (request.method() !== 'POST' || !request.url().includes('/api/workspace')) return;
      try {
        const body = JSON.parse(request.postData() ?? '{}') as {requestId?: string; operation?: unknown};
        if (typeof body.requestId !== 'string') return;
        posts.push({requestId: body.requestId, operation: JSON.stringify(body.operation)});
      } catch {
        /* a body this spec did not send is not this spec's business */
      }
    });

    let owner = '';
    let memberId = '';
    let baseline = -1;
    let bodyError: unknown = null;
    let teardownError: unknown = null;

    try {
      await signIn(page);
      const before = await packet(page);
      const member = (before.state?.members ?? []).find((m) => !m.archived);
      expect(member, 'the demo club needs at least one member that is not archived').toBeTruthy();
      owner = before.owner!;
      memberId = member!.id;
      expect(owner, 'the signed-in club has to have a tenant id').toBeTruthy();

      baseline = createdByThisSpec(before, memberId).length;
      // Printed, not only asserted: the run log then carries the club's own numbers before and
      // after, so the ledger can be checked without trusting that the assertions passed.
      console.log(`[pending-op] collections for ${memberId} before: ${baseline}`);

      await openCollections(page);

      // 1. One collection, answered normally.
      await recordCash(page, memberId);
      await expect
        .poll(async () => createdByThisSpec(await packet(page), memberId).length, {timeout: 60_000})
        .toBe(baseline + 1);
      expect(posts.length, 'the first collection has to have been sent').toBeGreaterThan(0);
      const firstId = posts[posts.length - 1].requestId;
      const afterFirst = posts.length;

      // 2. The same collection again, with the request delivered and its answer thrown away. The
      //    server applies it; the page never learns that it did. route.fetch() is what makes this
      //    the real case - the write lands, only the response is lost.
      let swallow = true;
      await page.route('**/api/workspace', async (route) => {
        if (route.request().method() !== 'POST' || !swallow) return route.continue();
        swallow = false;
        await route.fetch();
        await route.abort();
      });

      await recordCash(page, memberId);
      await expect.poll(async () => posts.length, {timeout: 30_000}).toBe(afterFirst + 1);
      const swallowedId = posts[posts.length - 1].requestId;

      // The server did receive and apply it, so the club now holds two collections.
      await expect
        .poll(async () => createdByThisSpec(await packet(page), memberId).length, {timeout: 60_000})
        .toBe(baseline + 2);

      // 3. The unanswered operation is on the device, with the id the lost request used.
      const key = 'gymos.pending-op:' + owner;
      const stored = await page.evaluate((k) => localStorage.getItem(k), key);
      expect(stored, 'the unanswered operation has to be kept on the device').toBeTruthy();
      expect((JSON.parse(stored!) as {id: string}).id).toBe(swallowedId);

      // 4. Reload, then retry the same collection the way a person would.
      await page.unroute('**/api/workspace');
      await page.reload({waitUntil: 'domcontentloaded'});
      await openCollections(page);
      await recordCash(page, memberId);
      await expect.poll(async () => posts.length, {timeout: 30_000}).toBeGreaterThan(afterFirst + 1);

      // 5. Still two collections, not three.
      await expect
        .poll(async () => createdByThisSpec(await packet(page), memberId).length, {timeout: 60_000})
        .toBe(baseline + 2);

      // 6. And the retry reused the id rather than minting a new one - the assertion that proves
      //    the wiring, because a new id would leave two rows while the server had applied three.
      const retried = posts.slice(afterFirst);
      expect(retried.length, 'the retry has to have been sent').toBeGreaterThan(0);
      expect(
        [...new Set(retried.map((p) => p.requestId))],
        'every attempt at the same collection has to carry the same requestId',
      ).toEqual([swallowedId]);
      // The second collection is its own operation, sent under its own id; only the retry after the
      // lost answer reuses one. If these were equal this spec would be proving nothing.
      expect(swallowedId, 'the second collection is a different operation from the first').not.toBe(firstId);

      // 7. The queue is empty again once the operation has landed.
      expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
    } catch (error) {
      bodyError = error;
    } finally {
      // Teardown runs whatever happened above: a spec that leaves collections behind on a failure
      // turns its own red run into a wrong number on a screen nobody connects to it.
      try {
        if (owner && memberId) {
          for (const payment of createdByThisSpec(await packet(page), memberId)) {
            const latest = await packet(page);
            const response = await page.request.post('/api/workspace', {
              headers: {
                'Content-Type': 'application/json',
                'X-GymOS-Tenant': owner,
                'X-GymOS-Sync-Mode': 'delta',
              },
              data: {
                operation: {type: 'payment.void', id: payment.id, reason: REASON, branch: payment.branch},
                requestId: crypto.randomUUID(),
                revision: latest.revision,
              },
            });
            expect(response.ok(), `teardown has to be able to void collection ${payment.id}`).toBeTruthy();
          }
          const after = createdByThisSpec(await packet(page), memberId).length;
          console.log(`[pending-op] collections for ${memberId} after: ${after} (baseline was ${baseline})`);
          expect(after, 'teardown has to leave the club with the collections it started with').toBe(baseline);
        }
      } catch (error) {
        teardownError = error;
      }
    }

    if (bodyError) throw bodyError;
    if (teardownError) throw teardownError;
  });
});
