# The pre-merge browser suite

The gate that runs on every pull request, against a production build of the branch itself.
The rules behind it are in `docs/QUALITY-GATE_AR_EN.md`; this file is only how to run it.

```
npm ci --prefix tests/e2e
cd tests/e2e
npx playwright install chromium          # once per machine
E2E_BASE_URL=http://127.0.0.1:3000 npm run test:public
```

`E2E_BASE_URL` is the app under test. Locally that is `npm run build && npm start` on port
3000; in CI the workflow starts the build itself. Two projects run every spec: `mobile-390`
and `desktop-1280`.

| Spec | What it proves |
| --- | --- |
| `specs/public-pages.spec.ts` | Every public page (Arabic and English) answers 200, declares the right `lang`/`dir`, shows a heading and a title, and does not scroll sideways. With `E2E_REQUIRE_CLEAN_CONSOLE=1` it also fails on a console error or a failed same-origin request. |
| `specs/cta-targets.spec.ts` | Every listed button opens the path its own words promise, a price or plan link never opens the club list, and two clicks really navigate. |
| `specs/footer-links.spec.ts` | Every footer link on every page that renders a footer answers (redirects followed), so there is no 404 hiding in the footer. |
| `specs/app-screens.spec.ts` | Signs in with a demo club owner, opens the club, walks the main screens, and fails on a console error or an error screen. Skipped unless `E2E_DEMO_EMAIL` and `E2E_DEMO_PASSWORD` are set. Read only. |

Reports land in `test-results/html` (open with `npm run report`); on failure Playwright
keeps a screenshot and a trace in `test-results/artifacts`. CI uploads both.

## Two places, two jobs

On a pull request the suite runs against a production build of that branch, in CI, with no
database and no messaging credentials: the structural checks (pages, languages, widths,
buttons, footer) run there. Against the live site, nightly, the same pages also run with
`E2E_REQUIRE_CLEAN_CONSOLE=1`, so console errors and failed requests are judged where the
environment is real, followed by the signed-in app screens.

A page we know is broken stays in the list with `knownBroken` and its reason. Playwright
treats it as an expected failure and fails the run the moment it starts passing, so the
entry cannot outlive the bug.

Adding a check: add the page to `PUBLIC_PAGES` in `specs/lib/visit.ts` and the button to the
`CASES` table in `specs/cta-targets.spec.ts`. Keep the failure message naming the page and
the label, because that name is what the person reading a red check sees first.

<!-- The merge gate checks itself: this line exists only to open a pull request against main. -->
