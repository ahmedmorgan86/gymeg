import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// The public assistant sits behind GYMOS_PUBLIC_ASSISTANT=1, and the two hosts drifted apart on
// it once already. shadow:compare now probes the flag on both hosts. The probe must stay free of
// model calls: an empty body is rejected as 400 before the model is reached on an enabled host,
// and a disabled host never gets that far.

const source=readFileSync(new URL('../scripts/shadow-compare.mjs',import.meta.url),'utf8');

test('the comparison probes the public assistant flag on both hosts', () => {
 assert.match(source,/probeAssistant\(ref\),\s*probeAssistant\(candidate\)/,'both hosts are probed');
 assert.match(source,/body: '\{\}'/,'the probe sends an empty body');
 assert.match(source,/body\.includes\('notEnabled'\)/,'a disabled host is recognised by its error');
 assert.match(source,/response\.status === 400\) return \{ state: 'enabled'/,'an enabled host is recognised by rejecting the body');
 assert.match(source,/assistant-config/,'a mismatch is reported as an assistant-config difference');
});

test('the probe can be skipped and costs no model call', () => {
 assert.match(source,/args\.includes\('--no-assistant'\)/,'--no-assistant is honoured');
 assert.doesNotMatch(source,/message: '[^']+'/,'the probe sends no question');
});
