# Security scanning

Four open-source scanners run on every pull request and on every push to `main`, plus a nightly
run at 03:15 Cairo and a manual dispatch. The workflow is `.github/workflows/security-scan.yml`.

The point of writing this down: a scanner is only useful if the next person knows what it checks,
what stops a merge, and what the licence allows. All four were reviewed on 2026-12-23 for a
closed-source product that is sold (GymEG is a SaaS, not a security product).

## What runs, and at which version

| Tool | Version | Licence | What it finds | Stops a merge? |
| --- | --- | --- | --- | --- |
| OSV-Scanner | 2.8.1 | Apache-2.0 | Dependency advisories from osv.dev | Yes |
| Trivy | 0.77.0 | Apache-2.0 (trivy-db too) | Dependency CVEs, Dockerfile misconfigurations | Yes for HIGH/CRITICAL unfixed CVEs, no for misconfigurations |
| Semgrep CE | 1.190.0 | Engine LGPL-2.1, registry rules under the Semgrep Rules License v1.0 | Static analysis of `app lib components hooks db` | Yes, on ERROR severity in product code |
| TruffleHog | 3.101.0 | AGPL-3.0 | Secrets in the working tree and in git history | No, report only |

Versions are pinned in the workflow's `env:` block. "latest" is banned: a scanner that changes
under us changes what the check means without a commit, and a red run must point at our code.

## Why two dependency scanners

On the 2026-12-23 trial, on the same lockfile, Trivy reported zero vulnerabilities and OSV-Scanner
reported two (`parse5` GHSA-wp8c-jm64-5g84 and `semver` GHSA-rfgr-cjwv-66j6). Trivy's database did
not have those advisories yet, and its npm analyser did not see the `parse5` dev dependency.
**Trivy alone is not enough for npm.** Both run, and the stricter result decides.

## Licence limits that shape the setup

- **TruffleHog is AGPL-3.0.** Running it in CI on our own code is internal use: no distribution, no
  network service, so nothing has to be published. It must **never** be bundled into anything we
  ship (the Windows app, the APKs, the server image): that would be conveying a combined work and
  AGPL would reach the whole product. It also always runs with `--no-verification`, because
  verifying a hit sends the credential to the provider, which is a real request against a real
  account.
- **Semgrep CE rules are not open source.** The engine is LGPL-2.1 and can be shipped inside a
  product (with LGPL obligations), but the registry rules are under the Semgrep Rules License v1.0:
  internal business use only, no distribution, and no offering them to others as a service. So the
  rules are fetched at run time and are never vendored into this repo, and no feature may expose
  scanning to clubs as a service. Writing our own rules would remove the constraint; Opengrep
  (engine LGPL-2.1) is the fallback if we ever need to redistribute a scanner, but it ships no
  maintained ruleset of its own.
- **OSV-Scanner and Trivy are Apache-2.0.** No restriction on commercial use or on shipping them.

## What gates, and why the rest does not

- **Dependency CVEs gate.** An unfixed advisory nobody can act on would keep `main` red forever, so
  Trivy runs with `--ignore-unfixed`.
- **Dockerfile and config misconfigurations do not gate.** The wppconnect image runs as root
  (DS-0002) and has no HEALTHCHECK (DS-0026). Those are hardening items, not reasons to block a
  release, and gating them would hide the findings that do matter.
- **Semgrep gates on ERROR severity in product code only.** The WARNING tier is mostly lint
  (bidirectional characters, non-literal RegExp). Findings outside product code (workflow YAML,
  build scripts, migrations) are reported in the run summary.
- **Secrets do not gate.** The Firebase client API key in `google-services.json` ships inside every
  APK by design, so TruffleHog always has that hit. What matters is a new detector appearing in the
  summary.

## Known findings still open (from the first full run, 2026-12-23)

These are outside the gated paths and are visible in the run summary:

1. 10 × `run-shell-injection` in workflow YAML and `.github/actions/playwright-browser/action.yml`.
   Real class of bug: an untrusted `${{ }}` value interpolated into a `run:` block. Highest
   priority of this list.
2. `missing-user` in `infra/wppconnect/wppconnect.Dockerfile:29`: the container runs as root.
3. `use-defused-xml-parse` in `mobile-android/build.py:33`.
4. `spawn-shell-true` in `scripts/vercel-npm.mjs:19`.
5. Two `react-insecure-request` hits in `scripts/test-*.mjs` and one `detected-bcrypt-hash` in a
   migration: not problems (a localhost `http://127.0.0.1` fetch and a seeded demo hash).

## Running the same checks locally

```bash
# dependencies (the same binary version the workflow pins)
osv-scanner scan source -r --format table .

# CVEs that gate
trivy fs --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 .

# static analysis of product code
semgrep --config p/default --metrics=off --severity ERROR --error app lib components hooks db

# secrets, report only, never verified
trufflehog filesystem . --no-verification --no-update --json | jq -r .DetectorName | sort | uniq -c
```

`--metrics=off` matters: Semgrep CE sends anonymous usage metrics by default.

## The Firebase API keys (checked 2026-12-23, read only)

Project `gymeg-mobile-notifications` holds two auto-created keys.

- **Android key** (the one in `google-services.json`, and therefore inside every APK): restricted to
  the Android apps `com.gymos.support`, `com.pushtorq.management`, `com.pushtorq.members`, each with
  a debug and a release SHA-1, and to 25 APIs. Being in the APK is by design. The debug fingerprints
  are public (the standard debug keystore), so the release fingerprint is what actually protects it.
- **Browser key**: restricted to the Identity Toolkit API, but with **no application restriction**.
  The console itself says "this key can currently be used with any application". It is not in the
  repo (the web key comes from `FIREBASE_WEB_API_KEY`), but adding HTTP-referrer restrictions for
  `gymeg.com` is the remaining hardening step.
- **Gemini API (`generativelanguage.googleapis.com`) is not enabled on this project**, and neither
  is the Firebase AI Logic API. So the key in the APK cannot spend Gemini quota.

## Lesson: a fail-closed check has to know every legitimate name first

The hardening patch made `readCounters` refuse any counter row whose collection is not in the
entity list, so the key can never be used to index a map before it is vetted. It is the right
shape of fix — and it took down the size bound for every club that has photos.

`photos` is a real counter row that is deliberately **not** one of the 25 entity collections: the
accounting has always added it separately (`if (r.collection !== 'photos')`), so it never appeared
in `collections` and the new check rejected it. `readCounters` returned `null`, the bound vanished,
and the hot path would have fallen back to a full read for every club with photos — a silent
degradation, not a visible error.

The integration test caught it before merge: `after seed: bound undefined must be >= exact 204324`.

**Before shipping a fail-closed check, enumerate the legitimate values and write them down** — not
the values the type says, the values the data actually contains. `photos` was invisible to the
type because it is handled by an explicit exception elsewhere. A check that fails closed on an
unknown name is only as good as that list; a missing name turns a security fix into an outage.
