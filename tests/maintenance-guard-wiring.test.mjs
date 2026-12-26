// The maintenance switch is only safe if the wiring matches the decision.
//
// Decision 26 December 2026: owner only passes; the guard sits in the one place every authenticated
// route and page resolves its role, before any data is read; APIs answer JSON 503 with a Retry-After
// and pages go to /maintenance. These assertions pin the wiring, because the decision function being
// right does not help if a route reads data first or the header never leaves the server.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const workspace = read('app/lib/server-workspace.ts');
const portal = read('app/api/member-portal/route.ts');
const page = read('app/page.tsx');
const route = read('app/api/maintenance/route.ts');
const cron = read('app/api/cron/maintenance-alert/route.ts');
const card = read('app/maintenance-switch.tsx');

test('the guard runs inside context(), the one place the role is resolved', () => {
  assert.match(workspace, /async function resolveContext\(/, 'the original resolver is kept');
  assert.match(workspace, /const ctx=await resolveContext\(allowClosedTrial\);\s*if\(ctx\)await guardMaintenance\(ctx\.role\)/, 'context() guards before returning');
  assert.match(workspace, /if\(!maintenanceBlocks\(state,role\)\)return;\s*\n\s*throw new CommercialError\('maintenance',503\)/, 'a non-owner is refused with 503');
});

test('a maintenance answer carries Retry-After, and only a maintenance answer does', () => {
  assert.match(workspace, /status===503&&\(data as \{error\?:unknown\}\|null\)\?\.error==='maintenance'/, 'the header is added by the shared reply()');
  assert.match(workspace, /headers\['Retry-After'\]='120'/, 'and it is the same 120 seconds the page sends');
});

test('the member portal is refused before it reads anything', () => {
  const handle = portal.slice(portal.indexOf('async function handle(request:Request)'));
  const guardAt = handle.indexOf('maintenanceState()).on');
  const firstRead = handle.indexOf('readMemberSpace');
  assert.ok(guardAt > -1, 'the portal checks the switch');
  assert.ok(firstRead > -1 && guardAt < firstRead, 'the check comes before the first data read');
  assert.match(handle, /return reply\(\{error:'maintenance'\},503\)/, 'and answers JSON 503, not HTML');
});

test('the console page goes to the maintenance page, not the error boundary', () => {
  assert.match(page, /error\.code==='maintenance'\)redirect\('\/maintenance'\)/, 'maintenance is handled before the other codes');
});

test('only the owner can read or flip the switch', () => {
  const gets = route.slice(route.indexOf('export async function GET'), route.indexOf('export async function POST'));
  const posts = route.slice(route.indexOf('export async function POST'));
  assert.match(gets, /ctx\.role !== 'owner'/, 'the state is owner only');
  assert.match(posts, /ctx\.role !== 'owner'/, 'and so is the toggle');
  assert.match(posts, /action: 'maintenance'/, 'the write goes through the audited commercial action');
  assert.match(posts, /resetMaintenanceCache\(\)/, 'and this instance forgets its cached answer at once');
});

test('the reminder starts at six hours, repeats no more than every two, and never switches itself off', () => {
  assert.match(cron, /FIRST_ALERT_MS = 6 \* 60 \* 60 \* 1000/);
  assert.match(cron, /REPEAT_MS = 2 \* 60 \* 60 \* 1000/);
  assert.match(cron, /now - last < REPEAT_MS/, 'a second alert inside two hours is skipped');
  assert.doesNotMatch(cron, /UPDATE gymos\.platform_settings SET payload=\$1, revision=revision\+1 WHERE id=1', \[\s*\{\s*\.\.\.payload, maintenance: \{ on: false/, 'the reminder never turns the switch off');
  assert.match(cron, /hour: '2-digit', minute: '2-digit'/, 'the alert names the clock time, not only the count');
});

test('the card shows when the switch was turned on, and hides itself from a non-owner', () => {
  assert.match(card, /شغالة من/, 'the on-state shows the time');
  assert.match(card, /r\.status===403\|\|r\.status===401/, 'a refused card renders nothing');
  assert.match(card, /متأكد/, 'turning it on asks first');
});

test('the owner finds the switch on the club settings screen, not on the cards page', () => {
  const settings=readFileSync(new URL('../app/club-settings.tsx',import.meta.url),'utf8');
  const cards=readFileSync(new URL('../app/cards.tsx',import.meta.url),'utf8');
  const card=readFileSync(new URL('../app/maintenance-switch.tsx',import.meta.url),'utf8');
  assert.match(settings,/import MaintenanceSwitch from '\.\/maintenance-switch'/,'the settings screen imports the card');
  assert.match(settings,/\{owner&&<MaintenanceSwitch ar=\{ar\}\/>\}/,'and renders it for the owner');
  assert.doesNotMatch(cards,/<MaintenanceSwitch/,'it no longer lives on the cards page, where nobody looked for it');
  assert.match(card,/if\(r\.status===403\|\|r\.status===401\)\{setHidden\(true\);return;\}/,'a non-owner gets nothing instead of an error they cannot act on');
  assert.match(card,/fetch\('\/api\/maintenance',\{cache:'no-store'\}\)/,'the card asks the route for the current state on mount');
});
