-- The uptime check, the licence reminders and the WhatsApp watchdog stop depending on GitHub.
--
-- GitHub's scheduler delivered 1 to 3% of the declared cron rate for every scheduled workflow in
-- this repository from 11 December: uptime.yml asks for every fifteen minutes and last fired on
-- 14 December at 14:12Z, licence reminders drifted by hours and lost a day, and the watchdog that
-- is supposed to notice a dead worker had run once in its life. None of that is fixable in a
-- workflow file, so the three jobs move here, where pg_cron has run the backup cleanups reliably.
--
-- Three design rules, each of which exists because of a way this can fail quietly:
--   1. The probe writes a row and a second job fills in the answer from net._http_response, because
--      pg_net is asynchronous and a job that assumed a synchronous reply would record nothing.
--   2. Staleness, not a single failure, is what alerts: the newest successful probe older than
--      three intervals. One blip must not page him, and a dead pg_cron must.
--   3. Every alert goes to the Vercel fallback, never to the project being watched. An alert path
--      inside the thing that is down is not an alert path.

CREATE TABLE IF NOT EXISTS gymos.uptime_probe(
  id bigserial PRIMARY KEY,
  request_id bigint,
  url text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status_code int,
  seconds numeric,
  ok boolean
);
CREATE INDEX IF NOT EXISTS uptime_probe_started ON gymos.uptime_probe(started_at DESC);
ALTER TABLE gymos.uptime_probe ENABLE ROW LEVEL SECURITY;
ALTER TABLE gymos.uptime_probe FORCE ROW LEVEL SECURITY;
DO $policy$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='gymos' AND tablename='uptime_probe' AND policyname='uptime_probe_app') THEN
    CREATE POLICY uptime_probe_app ON gymos.uptime_probe TO gymos_app USING (true) WITH CHECK (true);
  END IF;
END $policy$;
REVOKE ALL ON gymos.uptime_probe FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON gymos.uptime_probe TO gymos_app;
GRANT USAGE,SELECT ON SEQUENCE gymos.uptime_probe_id_seq TO gymos_app;

-- The secret the alert route expects. Reused from the scheduled-worker secret so there is one
-- credential to rotate, not two.
CREATE OR REPLACE FUNCTION gymos.uptime_secret() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,extensions AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='gymos_whatsapp_cron'
$$;
REVOKE ALL ON FUNCTION gymos.uptime_secret() FROM PUBLIC,anon,authenticated,gymos_app;

/** Issue one probe. Cheap, asynchronous, and it records the request so the answer can be found. */
CREATE OR REPLACE FUNCTION gymos.uptime_probe_issue(p_url text DEFAULT 'https://gymeg.com/api/health')
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,net,gymos AS $$
DECLARE v_request bigint;
BEGIN
  SELECT net.http_get(url:=p_url, timeout_milliseconds:=15000) INTO v_request;
  INSERT INTO gymos.uptime_probe(request_id,url) VALUES(v_request,p_url);
  RETURN v_request;
END $$;
REVOKE ALL ON FUNCTION gymos.uptime_probe_issue(text) FROM PUBLIC,anon,authenticated,gymos_app;

/**
 * Fill in the answers, then decide whether to alert.
 *
 * The staleness rule is the whole point: three intervals (fifteen minutes) without a successful
 * probe is an outage. A single failure is recorded and not alerted on, because a deploy that takes
 * ten seconds to come back is not news and alerting on it teaches him to ignore the alert.
 */
CREATE OR REPLACE FUNCTION gymos.uptime_reconcile(p_fallback text DEFAULT 'https://gymeg.vercel.app')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,net,gymos AS $$
DECLARE v_secret text; v_newest timestamptz; v_age int; v_fails int; v_alerted boolean:=false;
BEGIN
  UPDATE gymos.uptime_probe p
     SET finished_at=r.created, status_code=r.status_code,
         seconds=EXTRACT(EPOCH FROM (r.created-p.started_at)),
         ok=(r.status_code=200 AND r.created>p.started_at)
    FROM net._http_response r
   WHERE r.id=p.request_id AND p.finished_at IS NULL AND r.created IS NOT NULL;

  SELECT max(finished_at) INTO v_newest FROM gymos.uptime_probe WHERE ok;
  v_age:=COALESCE(EXTRACT(EPOCH FROM (now()-v_newest))::int, 999999);
  SELECT count(*) INTO v_fails FROM gymos.uptime_probe WHERE finished_at IS NOT NULL AND NOT ok AND finished_at>now()-interval '15 minutes';

  IF v_age>900 THEN
    SELECT gymos.uptime_secret() INTO v_secret;
    PERFORM net.http_post(
      url:=p_fallback||'/api/internal/uptime-alert',
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||COALESCE(v_secret,'')),
      body:=jsonb_build_object('state','down','seconds',v_age,'source','pg_cron','failures',v_fails),
      timeout_milliseconds:=15000);
    v_alerted:=true;
  END IF;
  RETURN jsonb_build_object('newest_ok_age_seconds',v_age,'failures_15m',v_fails,'alerted',v_alerted);
END $$;
REVOKE ALL ON FUNCTION gymos.uptime_reconcile(text) FROM PUBLIC,anon,authenticated,gymos_app;

/** The watchdog, in SQL: the worker's own trace row, read directly instead of over HTTP. */
CREATE OR REPLACE FUNCTION gymos.watchdog_reconcile(p_fallback text DEFAULT 'https://gymeg.vercel.app')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,net,gymos AS $$
DECLARE v_secret text; v_age int; v_status text; v_alerted boolean:=false;
BEGIN
  SELECT COALESCE(EXTRACT(EPOCH FROM (now()-COALESCE(last_finished_at,last_started_at)))::int, 999999), last_status
    INTO v_age, v_status
    FROM gymos.messaging_cron_runs WHERE name='whatsapp';
  IF v_age>5400 OR v_status IS DISTINCT FROM 'ok' THEN
    SELECT gymos.uptime_secret() INTO v_secret;
    PERFORM net.http_post(
      url:=p_fallback||'/api/internal/uptime-alert',
      headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||COALESCE(v_secret,'')),
      body:=jsonb_build_object('state','worker','seconds',v_age,'status',v_status,'source','pg_cron'),
      timeout_milliseconds:=15000);
    v_alerted:=true;
  END IF;
  RETURN jsonb_build_object('worker_age_seconds',v_age,'worker_status',v_status,'alerted',v_alerted);
END $$;
REVOKE ALL ON FUNCTION gymos.watchdog_reconcile(text) FROM PUBLIC,anon,authenticated,gymos_app;

-- Install the schedules. cron.schedule with a name upserts, so running this twice is harmless.
DO $$
BEGIN
  IF to_regnamespace('cron') IS NULL THEN RETURN; END IF;
  PERFORM cron.schedule('gymos-uptime-probe','*/5 * * * *', $job$SELECT gymos.uptime_probe_issue()$job$);
  PERFORM cron.schedule('gymos-uptime-reconcile','2-59/5 * * * *', $job$SELECT gymos.uptime_reconcile()$job$);
  PERFORM cron.schedule('gymos-watchdog','*/15 * * * *', $job$SELECT gymos.watchdog_reconcile()$job$);
  PERFORM cron.schedule('gymos-licence-reminders','15 6 * * *', $job$SELECT net.http_post(url:='https://gymeg.vercel.app/api/cron/licence-reminders', headers:=jsonb_build_object('Authorization','Bearer '||COALESCE(gymos.uptime_secret(),'')), timeout_milliseconds:=90000)$job$);
END $$;
