// Which specs the gate runs, computed from the directory instead of a hand-written list.
//
// The gate used to name five spec files in `test:public` and one in `test:app`. On 2026-12-22 that
// list was found to be stale: 13 specs existed in specs/ and six of them were named nowhere, so
// they had never run in CI at all. A list of names does not fail when a file is added; it just
// stops covering the directory, and the gate stays green while it covers less.
//
// This reads the directory, so a new spec runs by existing. The one thing that cannot be inferred
// is a spec that is known not to run yet, so that lives in uncovered.json, and tests/
// spec-coverage.test.mjs fails when an entry there is stale (its file is gone, or it is no longer
// needed because the reason no longer holds). Nothing is skipped silently: the count of excluded
// specs is printed on every run and asserted by the guard.
//
//   node specs-for-gate.mjs        -> every public spec, space separated (for the npm script)
//   node specs-for-gate.mjs app    -> the signed-in app suite
import {readdirSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const specsDir = resolve(here, 'specs');
export const uncoveredFile = resolve(here, 'uncovered.json');

// Two suites cannot run against a build with no database and no demo account, so they run in the
// live job instead, and the guard test asserts merge-gate.yml still names them there.
//   app-screens: needs a signed-in demo club owner.
//   api-smoke:   asks every API route for an answer, which needs the real backend.
// These are the only names that are not inferred from the directory.
export const APP_SPEC = 'app-screens.spec.ts';
export const BACKEND_SPECS = ['api-smoke.spec.ts'];

export function allSpecs() {
  return readdirSync(specsDir)
    .filter((file) => file.endsWith('.spec.ts'))
    .sort();
}

export function uncovered() {
  try {
    return JSON.parse(readFileSync(uncoveredFile, 'utf8'));
  } catch {
    return [];
  }
}

// Every spec except the signed-in suite and the ones explicitly recorded as not running yet.
export function publicSpecs() {
  const skip = new Set([APP_SPEC, ...BACKEND_SPECS, ...uncovered().map((entry) => entry.file)]);
  return allSpecs().filter((file) => !skip.has(file));
}

export function appSpecs() {
  return [APP_SPEC];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wanted = process.argv[2] === 'app' ? appSpecs() : publicSpecs();
  process.stdout.write(wanted.map((file) => `specs/${file}`).join(' '));
}
