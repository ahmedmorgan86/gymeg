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
  // Only a checklist line counts, and a ticked one wins. A pull request that quotes a failing
  // check in its opening prose ("- [ ] gate:ts ... failed") used to shadow the real, ticked line
  // further down, because find() took the first line that merely mentioned the marker. Filtering
  // to checklist-shaped lines is not enough on its own: a quoted line is often shaped like one.
  // So the ticked line is looked for first, and an unticked mention only counts when there is no
  // ticked line anywhere in the body (22 December 2026).
  const lines = body.split(/\r?\n/);
  const isItem = (candidate) => /^\s*[-*]\s*\[[ xX]\]/.test(candidate);
  const isTicked = (candidate) => /^\s*[-*]\s*\[[xX]\]/.test(candidate);
  const withMarker = lines.filter((candidate) => isItem(candidate) && candidate.includes(marker));
  if (!withMarker.some(isTicked)) {
    const mentioned = lines.some((candidate) => candidate.includes(marker));
    missing.push(
      mentioned
        ? `${label} (the item is mentioned in the body but never as a ticked "- [x]" checklist line)`
        : `${label} (the item is not in the pull request body at all)`,
    );
  }
}

if (missing.length) {
  console.error('The review checklist is incomplete. Tick each item in the pull request, or explain in a comment why the item does not apply and tick it after checking:');
  for (const item of missing) console.error(` - ${item}`);
  process.exit(1);
}

console.log(`All ${ITEMS.length} mandatory review items are ticked.`);
