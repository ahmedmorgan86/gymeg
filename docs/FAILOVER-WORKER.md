# The `gymeg-failover` Cloudflare Worker

**It is not in this repository.** That is the first thing to know, and it is why the
failover behaved in a way nobody could see from the code: the switch that decides
which origin answers gymeg.com lives only in the Cloudflare dashboard.

## What it does today (as of 17 December 2026, from `deploy/standby-vm.md`)

- `gymeg.com` and `www.gymeg.com` are routed by this Worker, not by DNS.
- Its primary origin is the Oracle standby (VM2, the box that serves the live site and
  whose Postgres is the live database). Vercel is its fallback.
- The direction is a code constant in the Worker, set on 6 December; there is no stored
  flag to flip and no automatic return to Vercel.
- That is why `curl -sD- https://gymeg.com/api/version` answers `x-served-by: mirror`.

## Why the fallback is wrong as it stands

The Worker's fallback origin, Vercel, is still pointed at the pre-migration Supabase
database. Measured on 17 December: same code on both origins, different data, seven
hours apart, with a member login code sent at 00:16 present on the box and absent on
Vercel. A failover therefore serves a working-looking app on stale records, with no
warning to anyone, and a staff member could act on it and believe it worked.

## What has to change, and only this

The failure branch. When the primary origin does not answer, the Worker must answer the
maintenance page itself (`public/maintenance.html`, committed 4c8bd865, dependency-free
and self-contained) with status 503, instead of proxying to Vercel. Normal routing stays
exactly as it is.

Shape of the patch, for whichever handler style the Worker uses:

```js
const MAINTENANCE = `<!doctype html>…`; // the contents of public/maintenance.html
const maintenance = () =>
  new Response(MAINTENANCE, {
    status: 503,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'retry-after': '120',
    },
  });

// in the existing handler, replace the "try Vercel" branch with:
//   return maintenance();
// and wrap the primary fetch so a thrown error or a 5xx answer also returns maintenance().
```

## The test path

Forcing the failure branch by pointing production at a dead origin is not acceptable,
even for seconds. Add a path the Worker answers only when the request carries a secret
value, for example `?failover-test=<secret>` compared against a Worker secret, and have
that request return `maintenance()` without touching either origin. A path anyone can
hit is a second way to see the maintenance page and will confuse a customer one day.

## Before and after of the script

To be recorded here once the script can be read: the full text before the change, the
full text after, and the date. It cannot be recorded yet because the only credential in
the vault for Cloudflare is an API token with no account login, and the Worker cannot be
read from outside the dashboard.
