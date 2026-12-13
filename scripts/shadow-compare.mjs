// Compare a candidate build against the live one, read only.
//
//   npm run shadow:compare -- --candidate https://gymeg-abc123.vercel.app
//   npm run shadow:compare -- --ref https://gymeg.com --candidate https://host --paths /api/version,/api/health
//
// Every path is a plain GET on both hosts: nothing is written, nothing signs in,
// no database is touched. One extra probe posts an empty body to the public assistant
// endpoint to compare its on/off flag between the hosts (--no-assistant skips it).
// Exit code 0 means every compared path matched, 1 means at least one status, JSON
// shape or assistant flag differed, 2 means the arguments were wrong.
import { DEFAULT_ALLOW, compareResponses } from '../app/lib/shadow.ts';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const trim = (value) => value.replace(/\/+$/, '');
const ref = trim(flag('ref', 'https://gymeg.com'));
const candidate = trim(flag('candidate', ''));
const paths = flag('paths', DEFAULT_ALLOW.join(','))
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const timeoutMs = Number(flag('timeout', '10000'));

if (!candidate) {
  console.error('Usage: npm run shadow:compare -- --candidate https://candidate-host [--ref https://gymeg.com] [--paths /api/version,/api/health]');
  process.exit(2);
}

const get = async (base, path) => {
  try {
    const response = await fetch(base + path, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      headers: { accept: 'application/json', 'x-gymeg-shadow': '1' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { status: response.status, body: await response.text(), contentType: response.headers.get('content-type') ?? '' };
  } catch (error) {
    return { status: 0, body: '', contentType: '', error: error instanceof Error ? error.message : String(error) };
  }
};

// The public assistant is behind a flag (GYMOS_PUBLIC_ASSISTANT=1). A host without it
// answers 503 notEnabled before it ever reads the body, and a host with it rejects this
// empty body as 400 invalid. Probing with an empty body therefore compares the flag on the
// two hosts without spending a model call or a visitor's daily allowance. The full
// catalogue proof is a separate real question, not something to run on every comparison.
const probeAssistant = async (base) => {
  try {
    const response = await fetch(base + '/api/public-assistant', {
      method: 'POST',
      redirect: 'manual',
      cache: 'no-store',
      headers: { 'content-type': 'application/json', 'x-gymeg-shadow': '1' },
      body: '{}',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    if (response.status === 503 && body.includes('notEnabled')) return { state: 'notEnabled', status: 503 };
    if (response.status === 400) return { state: 'enabled', status: 400 };
    return { state: `status-${response.status}`, status: response.status };
  } catch (error) {
    return { state: 'error', status: 0, error: error instanceof Error ? error.message : String(error) };
  }
};

const rows = [];
for (const path of paths) {
  const [live, next] = await Promise.all([get(ref, path), get(candidate, path)]);
  const result = live.error || next.error
    ? { match: false, diffs: [{ path: '/', kind: 'error', expected: live.error ?? live.status, actual: next.error ?? next.status }] }
    : compareResponses(live, next);
  rows.push({ path, liveStatus: live.status, candidateStatus: next.status, match: result.match, diffs: result.diffs });
}

if (!args.includes('--no-assistant')) {
  const [live, next] = await Promise.all([probeAssistant(ref), probeAssistant(candidate)]);
  rows.push({
    path: 'POST /api/public-assistant (config)',
    liveStatus: live.status,
    candidateStatus: next.status,
    match: live.state === next.state,
    diffs: live.state === next.state ? [] : [{ kind: 'assistant-config', path: '/state', expected: live.state, actual: next.state }],
  });
}

for (const row of rows) {
  console.log(`${row.match ? 'MATCH' : 'DIFF '} ${row.path}  ref=${row.liveStatus} candidate=${row.candidateStatus}`);
  for (const diff of row.diffs.slice(0, 12)) {
    const detail = 'expected' in diff ? ` ref=${String(diff.expected)} candidate=${String(diff.actual)}` : '';
    console.log(`      ${diff.kind} ${diff.path}${detail}`);
  }
}

const matched = rows.filter((row) => row.match).length;
const rate = rows.length ? Math.round((matched / rows.length) * 1000) / 10 : 0;
console.log(`\n${matched}/${rows.length} paths match (${rate}%) against ${ref}`);
process.exit(matched === rows.length ? 0 : 1);
