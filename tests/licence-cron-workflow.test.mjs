// On 18 December the licence-reminder workflow reported success while the route answered the
// maintenance page with status 200, so the job was green and nothing was reminded. A status code
// alone is not proof that the run happened: the job must read the JSON the route answers with.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/licence-reminders.yml', import.meta.url), 'utf8');

test('the reminder job fails when the answer is not the route JSON', () => {
  assert.match(workflow, /JSON\.parse\(fs\.readFileSync\("\/tmp\/out\.json"/, 'the job parses the body as JSON');
  assert.match(workflow, /is not JSON - a maintenance page or a redirect is not a run/, 'a maintenance page is a failure, not a run');
  for (const key of ['checked', 'sent', 'failed']) {
    assert.ok(workflow.includes(`"${key}"`), `the job requires ${key} to be a number`);
  }
  assert.match(workflow, /if\(body\.failed>0\)/, 'a failed send fails the job');
});

test('a bare 200 is no longer the gate', () => {
  assert.doesNotMatch(workflow, /^\s*\[ "\$code" = 200 \]\s*$/m, 'the old status-only check is gone');
});
