# Starting the gates by hand / تشغيل البوابات باليد

**Why this exists.** On 2026-12-19 the `pull_request` event stopped creating workflow runs for
this repository. New pull requests (#926, #927) got no `Merge gate`, no `Application quality`, no
`Screens` and no `Test harness` run, and a fresh push to a pull-request branch (`synchronize`) did
not create one either. CodeQL still ran, `push` to `main` still ran, and `workflow_dispatch`
started a run immediately, so the repository's Actions configuration is healthy: only the
`pull_request` trigger is not delivering.

**Use this while that is true.** Every gate workflow keeps its `pull_request` trigger and also
takes `workflow_dispatch`, so a run can be started from the branch by hand:

```bash
gh workflow run merge-gate.yml --ref <branch>
gh workflow run quality.yml --ref <branch>
gh workflow run test-harness.yml --ref <branch>
gh workflow run screens.yml --ref <branch>
```

Two things differ from a real pull-request run:

- `gate / review checklist` is skipped on a manual run (it reads `PR_BODY`, which only a pull
  request has). Run it locally instead, with the pull request's body:
  `PR_BODY="$(cat pr-body.md)" node tests/e2e/check-pr-checklist.mjs`
- The check runs attach to the branch commit, not to the pull request, so the required-checks
  rule does not see them. Merging is a deliberate decision on a green manual run until the
  trigger comes back, and the run URL belongs in the pull request.

**When it comes back.** Delete this note, and the `workflow_dispatch` blocks can stay: a gate that
can also be started by hand is never worse.

---

**بالعربي:** من 2026-12-19 حدث `pull_request` بقى مش بيعمل runs على الريبو ده (الـPRs الجديدة
مبقتش تاخد gate ولا quality ولا screens ولا harness، وحتى push على فرع الـPR مش بيعمل run)، في
حين إن CodeQL وpush على main و`workflow_dispatch` شغالين عادي. عشان كده كل بوابة بقى عندها
`workflow_dispatch` تتشغّل بيه باليد من الفرع. الفرق الوحيد إن `gate / review checklist` بيتخطى
(لأنه بيقرا وصف الـPR) — شغّله محليًا بـ`PR_BODY=... node tests/e2e/check-pr-checklist.mjs`،
والدمج يبقى قرار واعي على أساس run يدوي أخضر مع لينك الـrun في الـPR.
