# Roles and what each one can do

Source: `app/lib/access.ts` and `app/workspace.tsx` (`canOpenPage`).

There are four roles in a club: **owner**, **manager**, **reception**, **coach**.

| Role | What it means |
| --- | --- |
| Owner | The club's owner. Full administration of every branch. |
| Manager | Administration limited to the branches the owner gave them; a manager scoped to every branch gets full administration. |
| Reception | The front desk: members, attendance, classes, training and announcements, plus the member console. Two extra things only if the owner grants them: freezing a membership (`member.freeze`, which also opens the operations screen). |
| Coach | The training side only: overview, members, classes and training. |

## What the code enforces

- `fullAdministration(role, scope, branches)` is true for the owner, and for a manager whose scope covers every branch (`app/lib/access.ts:4`).
- The reception screen list is exactly `memberConsole, overview, members, attendance, classes, training, announcements` (`app/workspace.tsx:188`), so anything else is closed to reception by default.
- The coach screen list is exactly `overview, members, classes, training`.
- The assistant must never describe a role's ability beyond these lists, and never promises access the code does not grant.

## What this file does not answer

Who the staff at a specific club are, and which grants an owner gave a specific
person: that lives in the club's own data, not here.
