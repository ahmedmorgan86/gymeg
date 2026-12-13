# Plans, prices and the free trial

## What may be quoted

- A plan's name with its published monthly or annual price, exactly as the pricing
  page states it, and saying the figure comes from that page.
- That a free trial exists, and what the site says about it.

## What may not be quoted

- Any discount, any bespoke contract term, any rounding or arithmetic on a price,
  any comparison with another vendor. Those are agreed with the team.

## Where the numbers live

Not in this repository. `app/pricing/pricing-site.tsx` reads `plans` and renders
`plan.monthlyMinor` and `plan.annualMinor`; the numbers come from the commercial
plans table in the database, and the page also publishes them as schema.org
`offers` in a JSON-LD block.

- Source of truth for a visitor: the live page, `https://gymeg.com/pricing` (and
  `/en/pricing`).
- Source of truth for the code: the `plans` the pricing page is given, from the
  commercial plans table.
- Last read: see the line the evaluation prints when it starts; it reads the page
  at run time and never trusts a number written here.

## How the evaluation checks it

A price question is scored against what the page returns **during the run**: the
runner reads the JSON-LD offers from the live pricing page and substitutes the
current figure into the expected answer. A price that changed on the site cannot
pass an old test.
