// Shadow traffic: run a candidate build beside the live one on the same read-only
// request, then compare the two answers. Off unless SHADOW_ENABLED=1.
//
// What keeps it safe:
// - GET and HEAD only, allowlisted paths only, so no mutation is ever repeated.
// - A request carrying a cookie or an authorization header is never shadowed, so
//   a member's or an owner's session is never forwarded to the candidate host.
// - The live answer goes out first and the comparison runs after it inside
//   try/catch. A slow, broken or unreachable candidate cannot change what the
//   user gets. Fail-open, always.
// - No database writes, no queue, no paid service: counters live in process
//   memory and each comparison is one log line.

export const DEFAULT_ALLOW = ['/api/version', '/api/health'];
export const MAX_EXAMPLES = 20;
export const MAX_BODY_BYTES = 512 * 1024;

export type ShadowSettings = {
  enabled: boolean;
  origin: string;
  rate: number;
  maxPerMinute: number;
  allow: string[];
  timeoutMs: number;
};

export type Diff = {
  path: string;
  kind: 'status' | 'missing' | 'extra' | 'type' | 'shape' | 'error';
  expected?: unknown;
  actual?: unknown;
};

export type Comparison = {
  match: boolean;
  candidateStatus?: number;
  diffs: Diff[];
  error?: string;
  ms: number;
};

export type ShadowExample = {
  at: string;
  path: string;
  match: boolean;
  candidateStatus?: number;
  diffs: Diff[];
  error?: string;
};

type PathCounters = { compared: number; matched: number; mismatched: number; errors: number };

const counters = new Map<string, PathCounters>();
const examples: ShadowExample[] = [];
let bucketMinute = -1;
let bucketCount = 0;
let sequence = 0;

const positive = (raw: string | undefined, fallback: number): number => {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export function shadowSettings(env: Record<string, string | undefined> = process.env): ShadowSettings {
  const allow = (env.SHADOW_ALLOW ?? '').split(',').map((item) => item.trim()).filter(Boolean);
  return {
    enabled: env.SHADOW_ENABLED === '1',
    origin: (env.SHADOW_ORIGIN ?? '').trim().replace(/\/+$/, ''),
    rate: Math.min(1, positive(env.SHADOW_RATE, 0.05)),
    maxPerMinute: Math.max(1, Math.floor(positive(env.SHADOW_MAX_PER_MIN, 30))),
    allow: allow.length ? allow : DEFAULT_ALLOW,
    timeoutMs: Math.max(200, Math.floor(positive(env.SHADOW_TIMEOUT_MS, 2500))),
  };
}

export function shadowable(
  settings: ShadowSettings,
  request: { method: string; pathname: string; hasCredentials: boolean },
): boolean {
  if (!settings.enabled || !settings.origin) return false;
  const method = request.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return false;
  if (request.hasCredentials) return false;
  return settings.allow.some((allowed) => request.pathname === allowed || request.pathname.startsWith(`${allowed}/`));
}

export function hash32(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

// Deterministic for a given key, so a test can pin it and an operator can reason
// about it: the same path and sequence number always make the same decision.
export function sampled(key: string, rate: number): boolean {
  if (!(rate > 0)) return false;
  if (rate >= 1) return true;
  return hash32(key) / 0x100000000 < rate;
}

export function nextSampleKey(pathname: string): string {
  sequence += 1;
  return `${pathname}|${sequence}`;
}

// A hard ceiling per instance per minute, so a traffic spike cannot turn the
// candidate host into a load target.
export function allowShadowRequest(nowMs: number, maxPerMinute: number): boolean {
  const minute = Math.floor(nowMs / 60000);
  if (minute !== bucketMinute) {
    bucketMinute = minute;
    bucketCount = 0;
  }
  if (bucketCount >= maxPerMinute) return false;
  bucketCount += 1;
  return true;
}

export function jsonShape(value: unknown, depth = 0, maxDepth = 4): unknown {
  if (value === null) return 'null';
  if (depth >= maxDepth) return 'deep';
  if (Array.isArray(value)) return value.length ? [jsonShape(value[0], depth + 1, maxDepth)] : ['empty'];
  if (typeof value === 'object') {
    const shaped: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      shaped[key] = jsonShape((value as Record<string, unknown>)[key], depth + 1, maxDepth);
    }
    return shaped;
  }
  return typeof value;
}

// Shape only: values may differ (a build stamp, a live count), a key or a type may
// not. That keeps the report about the deploy rather than about the data.
export function diffShapes(expected: unknown, actual: unknown, prefix = '', depth = 0): Diff[] {
  if (depth >= 6) return [];
  if (Array.isArray(expected) || Array.isArray(actual)) {
    if (!Array.isArray(expected) || !Array.isArray(actual)) {
      return [{
        path: prefix || '/',
        kind: 'type',
        expected: Array.isArray(expected) ? 'array' : typeof expected,
        actual: Array.isArray(actual) ? 'array' : typeof actual,
      }];
    }
    if (expected.length === 0 || actual.length === 0) {
      if (expected.length === actual.length) return [];
      return [{ path: prefix || '/', kind: 'shape', expected: `${expected.length} item(s)`, actual: `${actual.length} item(s)` }];
    }
    return diffShapes(expected[0], actual[0], `${prefix}[0]`, depth + 1);
  }
  const bothObjects = expected !== null && actual !== null && typeof expected === 'object' && typeof actual === 'object';
  if (bothObjects) {
    const expectedObject = expected as Record<string, unknown>;
    const actualObject = actual as Record<string, unknown>;
    const expectedKeys = Object.keys(expectedObject).sort();
    const actualKeys = Object.keys(actualObject).sort();
    const diffs: Diff[] = [];
    for (const key of expectedKeys) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (!actualKeys.includes(key)) diffs.push({ path, kind: 'missing' });
      else diffs.push(...diffShapes(expectedObject[key], actualObject[key], path, depth + 1));
    }
    for (const key of actualKeys) {
      if (!expectedKeys.includes(key)) diffs.push({ path: prefix ? `${prefix}.${key}` : key, kind: 'extra' });
    }
    return diffs;
  }
  const expectedType = expected === null ? 'null' : typeof expected;
  const actualType = actual === null ? 'null' : typeof actual;
  if (expectedType !== actualType) return [{ path: prefix || '/', kind: 'type', expected: expectedType, actual: actualType }];
  return [];
}

type Answer = { status: number; body: string; contentType?: string };

const parsedBody = (answer: Answer): { ok: boolean; value?: unknown } => {
  const looksJson = (answer.contentType ?? '').includes('json') || /^\s*[[{]/.test(answer.body);
  if (!looksJson) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(answer.body) };
  } catch {
    return { ok: false };
  }
};

export function compareResponses(live: Answer, candidate: Answer): { match: boolean; diffs: Diff[] } {
  const diffs: Diff[] = [];
  if (live.status !== candidate.status) diffs.push({ path: 'status', kind: 'status', expected: live.status, actual: candidate.status });
  const liveJson = parsedBody(live);
  const candidateJson = parsedBody(candidate);
  if (liveJson.ok && candidateJson.ok) diffs.push(...diffShapes(liveJson.value, candidateJson.value));
  else if (liveJson.ok !== candidateJson.ok) {
    diffs.push({ path: 'body', kind: 'type', expected: liveJson.ok ? 'json' : 'text', actual: candidateJson.ok ? 'json' : 'text' });
  }
  return { match: diffs.length === 0, diffs };
}

export async function compareWithCandidate(input: {
  origin: string;
  pathname: string;
  search?: string;
  status: number;
  body: string;
  contentType?: string;
  timeoutMs?: number;
}): Promise<Comparison> {
  const started = Date.now();
  try {
    const response = await fetch(`${input.origin}${input.pathname}${input.search ?? ''}`, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      headers: { accept: 'application/json', 'x-gymeg-shadow': '1' },
      signal: AbortSignal.timeout(input.timeoutMs ?? 2500),
    });
    const compared = compareResponses(
      { status: input.status, body: input.body, contentType: input.contentType },
      { status: response.status, body: await response.text(), contentType: response.headers.get('content-type') ?? '' },
    );
    return { match: compared.match, candidateStatus: response.status, diffs: compared.diffs, ms: Date.now() - started };
  } catch (error) {
    return { match: false, diffs: [], error: error instanceof Error ? error.message : String(error), ms: Date.now() - started };
  }
}

export function recordShadow(pathname: string, comparison: Comparison): void {
  const entry = counters.get(pathname) ?? { compared: 0, matched: 0, mismatched: 0, errors: 0 };
  entry.compared += 1;
  if (comparison.error) entry.errors += 1;
  else if (comparison.match) entry.matched += 1;
  else entry.mismatched += 1;
  counters.set(pathname, entry);

  const summary = {
    path: pathname,
    match: comparison.match,
    candidateStatus: comparison.candidateStatus,
    ms: comparison.ms,
    diffs: comparison.diffs.slice(0, 8),
    error: comparison.error,
  };
  if (comparison.match) console.log('shadow_match', JSON.stringify(summary));
  else console.warn('shadow_diff', JSON.stringify(summary));

  if (!comparison.match) {
    examples.push({
      at: new Date().toISOString(),
      path: pathname,
      match: comparison.match,
      candidateStatus: comparison.candidateStatus,
      diffs: comparison.diffs.slice(0, 8),
      error: comparison.error,
    });
    if (examples.length > MAX_EXAMPLES) examples.shift();
  }
}

export function shadowStats(settings: ShadowSettings = shadowSettings()) {
  const byPath = [...counters.entries()]
    .map(([path, entry]) => ({ path, ...entry }))
    .sort((a, b) => b.compared - a.compared);
  const totals = byPath.reduce(
    (sum, entry) => ({
      compared: sum.compared + entry.compared,
      matched: sum.matched + entry.matched,
      mismatched: sum.mismatched + entry.mismatched,
      errors: sum.errors + entry.errors,
    }),
    { compared: 0, matched: 0, mismatched: 0, errors: 0 },
  );
  return {
    enabled: settings.enabled,
    origin: settings.origin,
    rate: settings.rate,
    maxPerMinute: settings.maxPerMinute,
    allow: settings.allow,
    totals: { ...totals, matchRate: totals.compared ? Math.round((totals.matched / totals.compared) * 1000) / 1000 : null },
    byPath,
    examples: [...examples].reverse(),
  };
}

export function resetShadowStats(): void {
  counters.clear();
  examples.length = 0;
  bucketMinute = -1;
  bucketCount = 0;
  sequence = 0;
}
