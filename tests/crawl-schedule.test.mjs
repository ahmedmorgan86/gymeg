import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const crawl = readFileSync(new URL('../.github/workflows/crawl.yml', import.meta.url), 'utf8');

// The smoke pass once crawled every page for a month because the schedule in the file said
// '17 */6' while the comparison inside the job still said '17 */2'. Nothing failed: the job
// simply took the other branch every time. These assertions make that drift a red test.
const crons = [...crawl.matchAll(/- cron: '([^']+)'/g)].map((m) => m[1]);
const gates = [...crawl.matchAll(/github\.event\.schedule == '([^']+)'/g)].map((m) => m[1]);

test('every cron in the crawl workflow drives a job', () => {
  assert.ok(crons.length >= 2, 'the file declares the smoke and sweep schedules');
  for (const cron of crons) {
    assert.ok(gates.includes(cron), `no job is gated on the cron ${cron}, so it would do nothing`);
  }
});

test('every job gate names a cron that is actually in the file', () => {
  for (const gate of gates) {
    assert.ok(crons.includes(gate), `a job waits for the cron ${gate}, which is not in this file`);
  }
});

test('both passes run the same reusable job', () => {
  const uses = [...crawl.matchAll(/uses: \.\/\.github\/workflows\/crawl-pass\.yml/g)];
  assert.equal(uses.length, 2, 'smoke and sweep are the same job definition, called twice');
});
