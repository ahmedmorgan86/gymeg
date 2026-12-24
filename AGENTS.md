<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Writing code

Before writing, read `.agents/rules/ponytail.md`: the smallest change that fully works, every place it
must reach, one test for anything non-trivial, and never a shortcut through validation, security or
accessibility. It is a rule file, not a tool - nothing here installs or runs anything.

## Release

Before calling anything live, follow [docs/RELEASE-CHECKLIST.md](docs/RELEASE-CHECKLIST.md):
the head's `Application quality` **build step** green, and `/api/version` on gymeg.com returning that
commit.

Read a deployed page with a cache-buster (`?cb=<random>`); without one the edge can answer with a
copy from an earlier build, and a stale page read as evidence is how a 14-day trial was reported as
30 on 24 December 2026.
