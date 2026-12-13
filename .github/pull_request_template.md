## What this changes

<!-- One or two lines: what a person using GymEG will notice, and why. -->

## Mandatory review before merge

Every item is required. Tick it after you have actually checked it, not before. The
`gate / review checklist` job fails while any box is unticked, so a merge cannot land on
an unchecked list. The rules behind each item are in `docs/QUALITY-GATE_AR_EN.md`.

**TypeScript and Next.js**

- [ ] <!-- gate:ts --> Typecheck and lint pass locally (`npm run typecheck`, `npm run lint`), with no new `@ts-ignore` or `any` added to silence an error.
- [ ] <!-- gate:next --> The server/client boundary is respected: no secret or database access from a client component, and the cache choice (`dynamic`, `revalidate`) was made on purpose.
- [ ] <!-- gate:twice --> Every stateful or scheduled path is safe to run twice: a retry, a double click, two tabs, or two overlapping cron runs cannot double-charge, double-send or double-write.

**Security**

- [ ] <!-- gate:secrets --> No secret appears in code, logs, a client bundle or an error message, and any new environment variable is in `.env.example`.
- [ ] <!-- gate:authz --> Every new route or action checks session, role and club on the server; nothing is authorised by a browser-side flag.
- [ ] <!-- gate:input --> Every new input is validated, bounded (length, type, file size and type) and rate limited where it is expensive, and errors do not leak internals.

**Supabase / Postgres**

- [ ] <!-- gate:query --> Every query is filtered by club, bounded by a limit, and free of an N+1 in a list screen.
- [ ] <!-- gate:index --> Every new filter, join or sort column has an index, added as a migration, created concurrently when the table is live.
- [ ] <!-- gate:rls --> Row level security covers every new table or column, and a second club cannot read it (tested, not assumed).

**Interface and accessibility**

- [ ] <!-- gate:ui --> I looked at the screen on 390 and 1280, Arabic and English, light and dark: nothing overflows, nothing hides under the fold, no clipped text.
- [ ] <!-- gate:a11y --> Keyboard reachable, visible focus, labelled inputs, readable contrast, and async results announced.
- [ ] <!-- gate:copy --> Every link and button goes where its words say (a prices button opens `/pricing`, a trial button opens `/demo`), and prices and version numbers match this release.

## Evidence

<!-- Screenshots, the run link, the failing-then-passing check, the measurement. One line each. -->
