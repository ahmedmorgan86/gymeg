# Vercel is frozen on purpose (2026-12-17)

`vercel.json` sets `git.deploymentEnabled.main = false`. That is deliberate, not an oversight.

Why: Vercel builds every push to `main` with nothing judging the commit, while the box now
refuses to deploy a commit whose checks failed, were cancelled, or never registered. On
2026-12-17 gymeg.vercel.app served 7ebd051b, a commit the box's CI gate had refused. Vercel is
not the failover path (the worker's only origin is mirror2.gymeg.com, which is the gated box),
but a public host serving an unjudged build is still a hole.

What would replace it: a `release` branch that the box fast-forwards only after the gate accepts
a commit, with Vercel's production branch pointed at it. That needs a GitHub token with write
access (the box cannot push) and one Vercel dashboard change.

Until then the Vercel host will go stale. A stale build nobody reaches is better than a fresh
build the gate refused. Remove `"main": false` only when the release branch exists.
