// The merge gate reads the review checklist out of the pull request body. A pull request that
// quotes a failing check in its opening prose used to turn the gate red on a body that was fully
// ticked, because the first line mentioning the marker won. These cases pin the rule: a ticked
// line wins wherever it sits, and an item that is only mentioned is still refused.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const SCRIPT = 'tests/e2e/check-pr-checklist.mjs';
const ITEMS = [
  ['gate:ts', 'TypeScript: typecheck and lint pass, no new @ts-ignore or any used to silence an error'],
  ['gate:next', 'Next.js: server/client boundary respected, no secret or database access from a client component, cache choice made on purpose'],
  ['gate:twice', 'Every stateful path is safe to run twice (retry, double click, two tabs, overlapping cron)'],
  ['gate:secrets', 'No secret in code, logs, client bundle or error text; new env vars added to .env.example'],
  ['gate:authz', 'Every new route or action checks session, role and club on the server, not in the browser'],
  ['gate:input', 'Every input validated, bounded, and rate limited where it is expensive'],
  ['gate:query', 'Every query is filtered by club, bounded by a limit, and free of an N+1 in a list screen'],
  ['gate:index', 'Every new filter, join or sort column has an index, added as a migration'],
  ['gate:rls', 'Row level security covers every new table or column, tested against a second club'],
  ['gate:ui', 'The screen was looked at on 390 and 1280, Arabic and English, light and dark'],
  ['gate:a11y', 'Keyboard reachable, visible focus, labelled inputs, readable contrast'],
  ['gate:copy', 'Every link and button goes where its words say, and prices and version numbers match the release'],
];

function body(overrides = {}) {
  return ITEMS.map(([marker, label]) => `${overrides[marker] ?? '- [x]'} ${marker} — ${label}`).join('\n');
}

function run(prBody) {
  const dir = mkdtempSync(join(tmpdir(), 'checklist-'));
  const file = join(dir, 'body.md');
  writeFileSync(file, prBody);
  try {
    execFileSync(process.execPath, [SCRIPT], {env: {...process.env, PR_BODY: prBody}, stdio: 'pipe'});
    return {code: 0, stderr: ''};
  } catch (error) {
    return {code: error.status, stderr: String(error.stderr ?? '')};
  } finally {
    writeFileSync(file, '');
  }
}

test('a fully ticked checklist passes', () => {
  assert.equal(run(body()).code, 0);
});

test('a quoted unticked line above the ticked one does not turn the gate red', () => {
  const quoted = `Failing check, quoted from the run:\n- [ ] gate:ts — TypeScript: typecheck and lint pass, no new @ts-ignore or any used to silence an error\n`;
  assert.equal(run(`${quoted}\n## Checklist\n${body()}`).code, 0);
});

test('a blockquoted unticked line above the ticked one does not turn the gate red', () => {
  const quoted = `> - [ ] gate:ts — TypeScript: typecheck and lint pass, no new @ts-ignore or any used to silence an error\n`;
  assert.equal(run(`${quoted}\n${body()}`).code, 0);
});

test('an item mentioned only in prose is still refused, and says why', () => {
  const prose = 'gate:rls is covered by the migration in this pull request.';
  const result = run(`${body({ 'gate:rls': '' }).replace(/- \[x\] gate:rls[^\n]*\n?/, '')}\n${prose}`);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /gate:rls|Row level security/);
  assert.match(result.stderr, /never as a ticked/);
});

test('an item left unticked is refused', () => {
  const result = run(body({ 'gate:copy': '- [ ]' }));
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Every link and button/);
});

test('an item missing from the body is refused as missing', () => {
  const result = run(body().replace(/- \[x\] gate:a11y[^\n]*\n?/, ''));
  assert.equal(result.code, 1);
  assert.match(result.stderr, /not in the pull request body at all/);
});
