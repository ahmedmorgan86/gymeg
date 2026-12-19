// The in-app update repro hung on the runner for 45 minutes and the job was killed with no log,
// so the gate waited and there was nothing to read. A step-level timeout makes it fail in ten
// minutes with a reason instead. The step stays in the gate: this is not an opt-out.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/quality.yml', import.meta.url), 'utf8');
const step = workflow.slice(workflow.indexOf('Prove the in-app update replaces the app'));

test('the in-app update repro fails in ten minutes instead of hanging', () => {
  assert.ok(step.length > 0, 'the step is still in the workflow');
  const head = step.slice(0, 200);
  assert.match(head, /timeout-minutes: 10/, 'the step carries a ten-minute timeout');
  assert.match(head, /shell: pwsh/, 'the step still runs');
});
