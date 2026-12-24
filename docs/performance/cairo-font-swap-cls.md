# The Cairo font swap and the public pages' CLS

Measured 24 December 2026 on 390x844, CPU x4, cold cache, slow 3G (400 kbps / 400 ms), `layout-shift`
observer that scrolls the whole page. Every figure below is one run of the same harness; where two
runs are quoted they returned the identical value.

## What the shift was

`/pricing` carried **CLS 0.1512** for weeks. It was not JavaScript: with every script blocked the
number stayed 0.1512, and with the font requests blocked it was **0.0000 with zero shift entries**.
The shift is the fallback font being replaced by Cairo: the fallback's line boxes and word widths do
not match Cairo's, so the hero (h1, lead, the monthly/annual toggle) and everything under it jumped
when the real font landed at ~6.2 s.

`@font-face` now carries a metric-compatible fallback beside Cairo (`Cairo Fallback`, with
`ascent-override:130.3%`, `descent-override:57.1%`, `line-gap-override:0%`, `size-adjust:95.4%`),
declared after Cairo in every `font-family` that names it. That is PR #1298, re-cut with the
`unicode-range` work as #1312.

| page | before | after |
|---|---|---|
| `/` | 0.0037 | 0.0007 |
| `/pricing` | 0.1512 | 0.0098 |
| `/features` | 0.0471 | 0.0462 |
| `/faq` | 0.0881 | 0.0296 |
| `/downloads` | 0.0062 | 0.0045 |

`/features` barely moved: what is left there is width, not height, and `size-adjust` can only
approximate the width of a fallback it cannot see. It is inside 0.05, and the vertical half of the
shift, which was the large one, is gone everywhere.

## The number moved between builds on its own, and it is not a fix

On `f724d86` the live `/pricing` measured **0.1512**; on `bb66357` it measured **0.0132**, with no
font fallback deployed in either. The four commits between them touch only app-shell CSS
(`.workspace-permissions>.sync-status`, `.sidebar`, `.brand .brand-word small`) and tests. The hero's
own rules, its text, and the font's request timing (start ~2.2 s, end ~6.15 s) are identical on both
builds; the only difference on the page is ~800 bytes of extra header markup.

So no merge fixed it. The number is a race between when the font arrives and when the page has been
laid out, and that race shifts with unrelated build changes. Do not credit a merge for it, and do not
read a build-to-build change in `/pricing` CLS as a fix.

## The preload experiment: tried, works, closed

Taking the pre-fix `/pricing` and adding **only** a `<link rel="preload" as="font">` for the Cairo
file took the page from **0.1512 to 0.0000, zero shift entries** (2 runs). It is the stronger number
and it is deliberately not shipped:

- 0.0000 against 0.0098 is not a difference a reader can feel; CLS is not a metric the owner makes
  decisions on, and both are far inside 0.05.
- A font preload was measured before, in PR #1220 (three 31 KB files), and cost **1.7 s of FCP**. The
  font is one 53 KB file now, so the cost would be smaller, but it was never measured in this shape.
- Trading a number nobody feels for first-paint time everybody feels is the wrong direction.

If someone wants it later: measure FCP, LCP and CLS on 3G and 4G before shipping, and do not assume
the old 1.7 s figure still applies.

## Baselines to compare against

On `bb66357`, before the fallback and the unicode range: `/` 0.0041, `/pricing` 0.0132,
`/features` 0.0467, `/faq` 0.0881, `/downloads` 0.0059.
