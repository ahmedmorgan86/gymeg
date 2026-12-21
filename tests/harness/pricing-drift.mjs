// Price drift on the live site.
//
// The prices a customer is quoted live in exactly one place in this repository - the plan data the
// pricing page renders from - and they also live in a database and a payment provider's dashboard.
// On 21 December a price changed in production and nothing in the gate noticed; the page and the
// expectation had drifted apart with no check watching. This is that check.
//
// It reads the plan data out of the page the visitor actually gets: the React Server Component
// payload embedded in the HTML, not the visible text and not an API. That is deliberate - a check
// that reads its expectation from the thing it is checking grades itself, and /api/commercial needs
// a session, so the page's own payload is the honest source.
//
// The expectation lives in pricing-expectations.json, next to this file, and moves in the same
// commit as any price change. A difference is reported as the plan, the field, the expected number
// and the found number, because "Standard monthly: expected 950.00, found 800.00" is the line that
// makes a drift obvious in one second.
//
// Run: node pricing-drift.mjs            (live site)
//      BASE_URL=http://127.0.0.1:3000 node pricing-drift.mjs

import {readFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || 'https://gymeg.com';
const PAGES = ['/pricing', '/en/pricing'];

/** The plans array out of the RSC payload in the page's HTML. */
export function plansFromHtml(html) {
  // The payload is JavaScript string-escaped, so the key arrives as \"plans\":[ and every quote
  // inside it as \". Find that array and walk it to its matching bracket, honouring escapes.
  const marker = html.indexOf('plans\\":[');
  if (marker < 0) throw new Error('no plans array in the page payload');
  const start = html.indexOf('[', marker);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) {
        const raw = html.slice(start, i + 1);
        // Undo the JavaScript string escaping: \" becomes " and \\ becomes \.
        const json = raw.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        return JSON.parse(json);
      }
    }
  }
  throw new Error('the plans array in the page payload never closed');
}

function money(minor) {
  return (minor / 100).toFixed(2);
}

/** Every field worth pinning, flattened to [label, value] pairs. */
function fields(plan) {
  return [
    ['monthly', plan.monthlyMinor],
    ['annual', plan.annualMinor],
    ['extra branch', plan.extraBranchMinor],
    ['branches', plan.limits?.branches],
    ['members', plan.limits?.members],
    ['staff', plan.limits?.staff],
  ];
}

async function fetchPlans(path) {
  const url = `${BASE}${path}?pricing-drift=${Date.now()}`;
  const response = await fetch(url, {headers: {'cache-control': 'no-cache', 'pragma': 'no-cache'}});
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return plansFromHtml(await response.text());
}

async function main() {
  const expectation = JSON.parse(await readFile(join(here, 'pricing-expectations.json'), 'utf8'));
  const problems = [];

  const byPath = new Map();
  for (const path of PAGES) {
    try {
      byPath.set(path, await fetchPlans(path));
    } catch (error) {
      problems.push(`${path}: could not be read - ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  for (const [path, plans] of byPath) {
    if (!Array.isArray(plans) || !plans.length) {
      problems.push(`${path}: the page carried no plans`);
      continue;
    }
    for (const expected of expectation.plans) {
      const found = plans.find((plan) => plan.id === expected.id);
      if (!found) {
        problems.push(`${expected.name} (${expected.id}): expected a plan on ${path}, found none`);
        continue;
      }
      for (const [label, value] of fields(expected)) {
        const actual = fields(found).find(([name]) => name === label)?.[1];
        if (value === undefined) continue;
        if (actual !== value) {
          const shown = ['monthly', 'annual', 'extra branch'].includes(label)
            ? `expected ${money(value)}, found ${actual === undefined ? 'nothing' : money(actual)}`
            : `expected ${value}, found ${actual === undefined ? 'nothing' : actual}`;
          problems.push(`${path} - ${expected.name} ${label}: ${shown}`);
        }
      }
      if (found.currency !== expected.currency) {
        problems.push(`${path} - ${expected.name} currency: expected ${expected.currency}, found ${found.currency}`);
      }
    }
    for (const extra of plans) {
      if (!expectation.plans.some((plan) => plan.id === extra.id)) {
        problems.push(`${path}: a plan the expectation does not know about - ${extra.name} (${extra.id})`);
      }
    }
  }

  // Both languages have to quote the same numbers; a drift between them is its own defect.
  if (byPath.size === 2) {
    const [a, b] = [...byPath.values()];
    for (const planA of a) {
      const planB = b.find((plan) => plan.id === planA.id);
      if (!planB) { problems.push(`${planA.name}: present on /pricing and missing on /en/pricing`); continue; }
      for (const [label, value] of fields(planA)) {
        const other = fields(planB).find(([name]) => name === label)?.[1];
        if (value !== other) {
          problems.push(`${planA.name} ${label}: /pricing says ${value} and /en/pricing says ${other}`);
        }
      }
    }
  }

  if (problems.length) {
    console.error(`Price drift against ${BASE} - ${problems.length} difference(s):`);
    for (const problem of problems) console.error(`  ${problem}`);
    console.error('');
    console.error('If a price really changed, update pricing-expectations.json in the same commit as the change.');
    process.exit(1);
  }

  const plans = [...byPath.values()][0] ?? [];
  console.log(`No price drift on ${BASE}: ${plans.length} plans match the expectation on ${PAGES.join(' and ')}.`);
  for (const plan of plans) {
    console.log(`  ${plan.name}: ${money(plan.monthlyMinor)} monthly, ${money(plan.annualMinor)} yearly, ` +
      `${money(plan.extraBranchMinor)} extra branch, ${plan.limits?.branches} branches / ${plan.limits?.members} members / ${plan.limits?.staff} staff`);
  }
}

main().catch((error) => {
  console.error(`Price drift could not run: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
