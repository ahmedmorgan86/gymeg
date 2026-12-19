# CI and environment notes / ملاحظات البيئة والـCI

Short notes for whoever meets these next.

## The data backend must be declared

`GYMOS_DATA_BACKEND` selects where club data lives. It has no default and no fallback:
`app/lib/firestore-db.ts` accepts only `postgres` or `firestore` and throws an error naming the
variable for anything else, including unset. A host that loses the variable refuses to serve
instead of quietly writing to the other backend, which is the failure that used to be invisible
because both backends work.

- Deployments: set `GYMOS_DATA_BACKEND=postgres` (production) in the host's environment.
- Tests: `npm test` and `npm run test:integration` prefix the command with
  `GYMOS_DATA_BACKEND=postgres`, so a local run and CI both have it.
- `.env.example` shows the value.

### The prefix is POSIX shell only

`"test": "GYMOS_DATA_BACKEND=postgres node --test tests/*.test.mjs"` works in bash, sh and the
GitHub Actions runners this repo uses. It does **not** work in Windows `cmd` or PowerShell, where
`VAR=value command` is parsed as a command named `VAR=value` and the job fails with
`'GYMOS_DATA_BACKEND=postgres' is not recognized`. If a Windows runner ever runs the suite, either
set the variable in the job's `env:` block or use a cross-platform runner script. A Windows-only
job failing on this is not a code fault.

## Running one part of the suite

```bash
GYMOS_DATA_BACKEND=postgres node --test tests/public-language.test.mjs
```

Tests import `app/**/*.ts` directly (Node type stripping), so no build step is needed. Tests that
import `firebase-admin`, `pg`, `sharp` or `@electric-sql/pglite` need `npm ci` first; without it
they fail on the import, not on the assertion.
