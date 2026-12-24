#!/usr/bin/env node
// What the harness-gate job should do with the Test harness result for one commit.
// Kept as a pure function so the decision can be tested without GitHub: see
// tests/harness-gate-decision.test.mjs.
//
// The rule the tests pin: a harness that never ran the suite says nothing about the commit.
// On 2026-12-22 a cancelled run (the browser install hit the job's 20 minute timeout, step 10
// skipped) was read as "the commit failed" and held 2eb794d1 out of production for hours.

export const SUITE_STEP = 'Sidebar and rail state grid';
export const BROWSER_JOB = 'harness / browser';

export function decideHarnessGate({ run, jobs = [], maxAttempts = 2 } = {}) {
  if (!run) return { decision: 'wait', reason: 'no Test harness run for this commit yet' };
  const status = run.status || '';
  if (status !== 'completed') return { decision: 'wait', reason: `harness run still ${status || 'running'}` };

  const conclusion = run.conclusion || 'unknown';
  if (conclusion === 'success') return { decision: 'pass', reason: 'the browser suite passed' };

  const browser = jobs.find((job) => (job.name || '').includes(BROWSER_JOB));
  const step = browser && (browser.steps || []).find((s) => (s.name || '') === SUITE_STEP);
  const suiteRan = Boolean(step && step.conclusion && step.conclusion !== 'skipped');

  if (!suiteRan) {
    const attempt = run.run_attempt || 1;
    if (attempt < maxAttempts) {
      return {
        decision: 'rerun',
        reason: `harness concluded '${conclusion}' before the suite ran (attempt ${attempt} of ${maxAttempts})`,
      };
    }
    return {
      decision: 'fail',
      reason: `harness concluded '${conclusion}' without running the suite on attempt ${attempt} of ${maxAttempts}`,
    };
  }
  return { decision: 'fail', reason: `the browser suite concluded '${conclusion}'` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const result = decideHarnessGate(JSON.parse(process.argv[2] || '{}'));
  // JSON, so the workflow parses one line with jq instead of splitting on a delimiter.
  process.stdout.write(`${JSON.stringify(result)}\n`);
}
