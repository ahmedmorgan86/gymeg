# GymEG test harness

Browser and contract tests for GymEG, kept out of the app's own `npm test` so they cannot
slow the unit runner or change its meaning.

## Why this exists

Three defects reached the user in one morning that no test caught: a sidebar that lost its
icons while an item was active, a Windows-app settings panel rendering on the public sign-in
page, and a login route that answered "sent" without sending anything. Each is a class, not
an incident, so each gets a suite.

## What runs today

`specs/sidebar-grid.spec.ts` — the sidebar and rail state grid. Every cell is one
combination of width (1280 / 390), language (ar / en), collapsed rail, active item, group
expansion, text size and drawer state. Each cell asserts geometry that must hold in every
state (an icon exists, sits inside its row and inside the sidebar, never overlaps or clips
its label, is fully opaque, is centred in the rail, the sidebar never scrolls sideways) and
then compares the shell against a committed screenshot.

Only the shell is screenshotted. The page behind it renders live panels whose numbers and
timestamps change between runs, and a screenshot that changes for reasons of its own teaches
people to ignore failures.

`specs/member-app.spec.ts` — the member app, real component, stubbed portal (`entries/member.tsx`).
Header pinned to the top edge with nothing above it (390, 390x640, 1280; light and dark; Arabic and
English; four scroll positions), the sign-in form never painted over a signed-in member while the
first request is pending, and visit counts, their Arabic wording and the history list agreeing.
`tests/music-csp-contract.test.mjs` asks the real redirect table and the real proxy whether the
music host is allowed by media-src.

## How it renders without a database

`entries/workspace.tsx` mounts the real `app/workspace.tsx` against a synthetic club built
from the app's own `emptyState` + `applyOperation`, and answers `/api/workspace` in the page.
No Next server, no Supabase, no network, no club data. `serve.mjs` serves that bundle plus the
repo's own fonts from `public/fonts`, so text renders the same on every machine.

## Running it

    cd tests/harness
    npm ci
    npx playwright install --with-deps chromium
    npm run browser                 # the grid, both widths
    npm run browser:update          # rewrite the committed screenshots after an intended change

A screenshot diff means the shell changed in a cell nobody looked at. Look at the diff in
`test-results/`, decide whether the new rendering is intended, and only then update.

## Ownership

This directory is owned by the test-harness work: test files, fixtures, runner config and the
CI jobs that run them. Application code, migrations and the deploy path are owned by the
application work. A test that needs an application change is reported, not patched.

## Still to come

- contract tests on user-facing routes (a route that says it did something must prove it did;
  a public route must answer identically whether a record exists or not)
- authorisation sweep across public pages (no authenticated-only or Windows-only surface on
  an unauthenticated page)
- accessibility (axe) and a performance budget for the main screens
- the live target: the same public suites, read-only, against https://gymeg.com on a schedule
- Vitest for pure units, once the browser suite is fast enough to be a merge gate
