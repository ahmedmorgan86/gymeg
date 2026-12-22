// Reads the pull request body and refuses the merge when a mandatory review item is not
// ticked. The checklist itself lives in .github/pull_request_template.md; the markers
// below are the contract between the two files, so wording can change without breaking
// the gate and an item cannot be silently dropped from the template.
//
//   PR_BODY="$(cat body.md)" node tests/e2e/check-pr-checklist.mjs
//
// A tick is an author's statement that the item was checked. This script proves the
// statement was made, not that it was true; the browser suite and the rest of the
// required checks are what make the statement cost something.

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

const body = process.env.PR_BODY ?? '';
if (!body.trim()) {
  console.error('No pull request body was supplied (PR_BODY is empty). The review checklist is mandatory, so this check cannot pass.');
  process.exit(1);
}

const missing = [];
for (const [marker, label] of ITEMS) {
  const line = body.split(/\r?\n/).find((candidate) => candidate.includes(marker));
  if (!line) {
    missing.push(`${marker} missing: ${label} (the item is not in the pull request body at all)`);
    continue;
  }
  if (!/^\s*[-*]\s*\[[xX]\]/.test(line)) missing.push(`${marker} not ticked: ${label}`);
}

if (missing.length) {
  // The marker, not the sentence, is what an author can act on: `gate:ui not ticked` says which
  // line of the template to find, and the count says how much of it is left. A message that
  // only repeats the label left the reader matching prose against prose (2026-12-22).
  const ticked = ITEMS.length - missing.length;
  console.error(`The review checklist is incomplete (${ticked} of ${ITEMS.length} ticked). Tick each item in the pull request, or explain in a comment why the item does not apply and tick it after checking:`);
  for (const item of missing) console.error(` - ${item}`);
  process.exit(1);
}

console.log(`All ${ITEMS.length} mandatory review items are ticked.`);
