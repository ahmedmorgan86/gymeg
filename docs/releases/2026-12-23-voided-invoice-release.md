# 23 December 2026 - voiding an invoice, and what a closed month shows

One line for the morning report, and the detail behind it for whoever reads the books later.

## The line

> A voided invoice keeps the total where it was and moves the type: a November invoice voided in
> December makes November's export show less membership and more advance, with the same total.

## Why the numbers move

Before this change an invoice carrying a live payment could not be voided at all, so the money stayed
collected with nothing to show for it. Voiding is now allowed, and the money it releases becomes the
member's advance credit instead of vanishing. The receipt that paid it keeps its total but its split
moves out of `membership` (or `coaching`) and into `advance`.

A closed month is not rewritten: the total is identical, the type is what changed. That is the
difference between a correction and an error, and it is worth saying out loud rather than letting
somebody discover a November export whose membership line is smaller than they remember.

## What is recorded

`invoice.void` now writes the released pairs into its event detail - `payment-id:minor` for every live
allocation, after the reason staff typed. Once the release clears the allocations, that event is the
only record of which receipts paid a voided invoice.

Nothing about a real club is affected yet: the platform has no live customer gyms at this date, so this
is a note for the first real set of books. When a real club is running, the line belongs on a page
rather than in this folder.
