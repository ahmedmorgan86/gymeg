-- The club health table the platform owner reads: one row per club with the last
-- console activity, members added and invoices issued in the last seven days, and
-- how many in-app assistant questions went unanswered. One view, no third-party
-- analytics, and no new writes on the hot path except the assistant fallback below.
--
-- The view is owned by the migration role (which bypasses RLS) so a single read can
-- span clubs; it is granted to the runtime role only, and the page that reads it
-- (/platform/health) refuses anyone who is not a platform admin before it queries.
-- Every club is reached through tenants.storage_key, the same owner key gym_states
-- and gym_entities use.

-- Assistant questions that the screen guide had to answer because the model could
-- not (or because its answer was unusable). Only those are stored: a question the
-- assistant answered well is not a product signal and is not kept. The route inserts
-- at most one small row on that path, and the club health view counts the last week.
CREATE TABLE IF NOT EXISTS gymos.assistant_questions (
  id bigserial PRIMARY KEY,
  tenant_id text NOT NULL,
  section text,
  lang text NOT NULL DEFAULT 'ar',
  answered boolean NOT NULL DEFAULT false,
  asked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assistant_questions_recent ON gymos.assistant_questions(tenant_id, asked_at DESC);
REVOKE ALL ON gymos.assistant_questions FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,DELETE ON gymos.assistant_questions TO gymos_app;
GRANT USAGE,SELECT ON SEQUENCE gymos.assistant_questions_id_seq TO gymos_app;

CREATE OR REPLACE VIEW gymos.club_health AS
SELECT
  t.id AS tenant_id,
  t.name AS club,
  s.updated_at AS last_activity,
  m.members_added AS members_added_7d,
  i.invoices_issued AS invoices_issued_7d,
  COALESCE(q.unanswered, 0) AS assistant_unanswered_7d
FROM gymos.tenants t
LEFT JOIN gymos.gym_states s ON s.user_id = t.storage_key
LEFT JOIN (
  SELECT owner_id, count(*)::int AS members_added
  FROM gymos.gym_entities
  WHERE collection = 'members' AND (payload->>'joined') >= to_char(now() - interval '7 days', 'YYYY-MM-DD')
  GROUP BY owner_id
) m ON m.owner_id = t.storage_key
LEFT JOIN (
  SELECT owner_id, count(*)::int AS invoices_issued
  FROM gymos.gym_entities
  WHERE collection = 'invoices'
    AND COALESCE(NULLIF(payload->>'at',''), payload->>'due') >= to_char(now() - interval '7 days', 'YYYY-MM-DD')
  GROUP BY owner_id
) i ON i.owner_id = t.storage_key
LEFT JOIN (
  SELECT tenant_id, count(*)::int AS unanswered
  FROM gymos.assistant_questions
  WHERE NOT answered AND asked_at >= now() - interval '7 days'
  GROUP BY tenant_id
) q ON q.tenant_id = t.id;

REVOKE ALL ON gymos.club_health FROM PUBLIC,anon,authenticated;
GRANT SELECT ON gymos.club_health TO gymos_app;
