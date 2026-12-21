-- The club health table at /platform/health reads gymos.club_health, and nothing ever created it:
-- the page and its reader landed without this view, so the page could only fail. This is the view.
--
-- Everything here comes from tables that already exist. gymos.workspace_events carries one row per
-- change with its club, collection and time, which is enough for members added and invoices issued
-- and for when the club's console was last touched.
--
-- assistant_unanswered_7d is NULL on purpose, not zero: the assistant does not record its questions
-- in this build, so there is no number to report, and a zero would read as "nothing went unanswered".
-- It becomes real when the questions are recorded with their answered flag.

CREATE OR REPLACE VIEW gymos.club_health AS
SELECT t.id AS tenant_id,
       t.name AS club,
       e.last_activity,
       coalesce(e.members_added_7d, 0)::int AS members_added_7d,
       coalesce(e.invoices_issued_7d, 0)::int AS invoices_issued_7d,
       NULL::int AS assistant_unanswered_7d
  FROM gymos.tenants t
  LEFT JOIN (
    SELECT tenant_id,
           max(created_at) AS last_activity,
           count(*) FILTER (
             WHERE collection = 'members' AND event_type = 'entity.upsert'
               AND created_at > now() - interval '7 days'
           ) AS members_added_7d,
           count(*) FILTER (
             WHERE collection = 'invoices' AND event_type = 'entity.upsert'
               AND created_at > now() - interval '7 days'
           ) AS invoices_issued_7d
      FROM gymos.workspace_events
     GROUP BY tenant_id
  ) e ON e.tenant_id = t.id
 WHERE t.name NOT LIKE '[deleted]%';

REVOKE ALL ON gymos.club_health FROM PUBLIC;
GRANT SELECT ON gymos.club_health TO gymos_app;
