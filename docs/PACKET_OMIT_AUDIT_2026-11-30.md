# Packet omission audit, 2026-11-30

Question: which consumers read `state.visits` from the client packet, and is each covered by a reader or server-side only? Method: grep of `visits` over `app/` at main 5761610, then reading each call site. Static reading only; no production flip was made.

| Consumer | Runs where | Status |
|---|---|---|
| Overview ring, member issue (`workspace.tsx` `issueOf`, `quota-compose.ts`) | client | Covered: `quota-issues` reader (`QUOTA_ISSUES`) plus `composeIssue`; strict mode shows "unknown", never a wrong Active |
| Renewals / needs attention (`daily-home.tsx`) | client | Not a visits consumer: uses member `expires` and `awaitingSubscription` |
| Today count and latest list (`daily-home.tsx`, `operations.tsx`) | client | Covered: `today-visits` |
| Present now (`operations.tsx`) | client | Covered: `present-visits` / `open-visits` |
| Last visit per member (`workspace.tsx`, `whatsapp.ts` `dueMessages`, `manual-whatsapp.ts`) | client | Covered: `last-visits`; both functions already take the server map |
| Attendance table and trend (`workspace.tsx`) | client | Covered: `attendance`, `visit-trend` |
| Member profile, member console summary and history (`member-profile.tsx`, `member-console.tsx`, `member-console.ts`) | client | Covered: `member-detail`, `member-history`, `member-summaries`; packet fallback only when readers are off |
| QuickVisit (`quick-visit.tsx`) | client | Not a visits consumer: its `.visits` hits are `plan.visits`. The quota gate runs on the server in `domain.ts` over full state |
| Check-in profile (`checkin-profile.ts`) | client | Covered: open-visits variant exists |
| Full report export (`full-report.ts`, `/api/reports/export`) | server | Unaffected: reads full state with `readSpace` |
| Device bridge (`device-bridge.ts`, `/api/device-events`) | server | Unaffected: `readSpace` or its own slice |
| Hot ops (`hot-op-plans.ts`) | server | Unaffected: builds its own slices from the database |
| Offline sync (`use-offline.ts`) | client | Sends the same lazy header only when `OMIT_CAPABLE`; offline visits are reduced on the server |

Result: no missing reader was found. The "readers that do not exist yet" note in `app/packet-capable.ts` predates the readers listed above. What is still missing is evidence, not code: a production QA pass with all reader flags on and the omit flags on, on a preview first.

Enabling packet omission still needs `GYMOS_PACKET_OMIT_VISITS=1`, `NEXT_PUBLIC_GYMOS_PACKET_OMIT=1` and `NEXT_PUBLIC_GYMOS_LAZY_STRICT=1` plus a redeploy, and a full QA pass with rollback ready. This PR changes nothing at runtime.
