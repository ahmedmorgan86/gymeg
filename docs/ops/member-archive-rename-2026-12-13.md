# Archived member records: rename and phone shape (2026-12-13)

Tenant: `tenant:3b073e37-eff8-40fc-93c8-2bdcfc62777c` (Morgan Club). Table: `gymos.gym_entities`,
`collection='members'`.

## What was done

Fourteen archived records were renamed and given the canonical phone shape (leading `0`,
`01xxxxxxxxx`, no `+20`). Nothing else in the payload changed, no record was deleted, and no
active record was touched.

- Name: `QA-<joined date> <old name> (مؤرشف)`
- Phone: `+20xxxxxxxxxx` and `20xxxxxxxxxx` became `0xxxxxxxxxx`; anything already canonical stayed as is.

## Before / after

| Check | Before | After |
| --- | --- | --- |
| Members in tenant | 34 | 34 |
| Archived (`payload->>'archived' = 'true'`) | 14 | 14 |
| Active | 20 | 20 |
| `md5` over every `pin_hash` in `gymos.gym_entities` | `db1a6015b11656f460f380109e8e7255` | `db1a6015b11656f460f380109e8e7255` |

The identical `pin_hash` checksum is the proof that no PIN hash was read or written.

The other tenant in the same table (`tenant:ba696734-c326-45fa-b8ed-2cb519385702`, 87 members)
was not touched: the update matched the fourteen `entity_id` values only.

## Restoring the pre-change state

`member-archive-snapshot-2026-12-13.json` in this folder holds each of the fourteen records as it
was: `entity_id`, `owner_id`, and the pre-change `name` and `phone` (plus `archived`, `branch`,
`joined`, `demo`, `id` for context). It is trimmed on purpose - the health, address, contract and
card fields of those records are not in it, because the change never touched them and they do not
belong in git history.

To roll back one record:

```sql
UPDATE gymos.gym_entities
   SET payload = payload || jsonb_build_object('name', '<snapshot name>', 'phone', '<snapshot phone>')
 WHERE entity_id = '<entity_id>' AND collection = 'members' AND payload->>'archived' = 'true';
```

## Login check afterwards

One real sign-in attempt against production, for an active record that has a PIN
(`2d67edb8-3990-4ac2-bd36-af87ffe36b06`, phone `01210237652`, the WhatsApp reminder test record),
with a deliberately wrong PIN:

```
POST https://gymeg.com/api/member-session  {"phone":"01210237652","pin":"987654"}
-> 401 {"error":"invalidCredentials"}
```

The attempt reached the database (`gymos.member_code_attempts` got a fresh bucket at
2026-12-13 16:11:37Z), so the sign-in path resolved the active record and ran the PIN comparison
instead of failing earlier. The PIN itself was wrong by design, so this proves the path, not a
successful login.
