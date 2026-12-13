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
| `specs/public-pages.spec.ts` | Every public page (Arabic and English) answers 200, declares the right `lang`/`dir`, shows a heading and a title, does not scroll sideways, and loads with no console error and no failed same-origin request. |
| `specs/cta-targets.spec.ts` | Every listed button opens the path its own words promise, a price or plan link never opens the club list, and two clicks really navigate. |
| `specs/footer-links.spec.ts` | Every footer link on every public page answers (redirects followed), so there is no 404 hiding in the footer. |
| `specs/app-screens.spec.ts` | Signs in with a demo club owner, opens the club, walks the main screens, and fails on a console error or an error screen. Skipped unless `E2E_DEMO_EMAIL` and `E2E_DEMO_PASSWORD` are set. Read only. |

Reports land in `test-results/html` (open with `npm run report`); on failure Playwright
keeps a screenshot and a trace in `test-results/artifacts`. CI uploads both.

Adding a check: add the page to `PUBLIC_PAGES` in `specs/lib/visit.ts` and the button to the
`CASES` table in `specs/cta-targets.spec.ts`. Keep the failure message naming the page and
the label, because that name is what the person reading a red check sees first.
