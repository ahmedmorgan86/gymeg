-- Subscription lifecycle batch 1: three grace days after the term ends (trial and
-- paid alike, approved by Ahmed 20 Dec 2026) and cancellation that runs to the end
-- of the paid period and then locks with no grace.
ALTER TABLE gymos.tenant_licenses
  ADD COLUMN IF NOT EXISTS grace_until timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancel_reason text,
  ADD COLUMN IF NOT EXISTS auto_renew boolean NOT NULL DEFAULT false;

-- Existing licences get their grace window from the term they already have, so a
-- club that ended yesterday is in grace on deploy instead of locked by the deploy.
UPDATE gymos.tenant_licenses
SET grace_until=ends_at+interval '3 days'
WHERE grace_until IS NULL AND ends_at IS NOT NULL AND mode<>'perpetual' AND cancelled_at IS NULL;

-- Narrow privilege boundary, same pattern as start_public_trial: the club owner (or
-- the platform owner) may cancel or un-cancel their own subscription, never edit a
-- licence directly. Cancellation only stamps cancelled_at; the term, limits and
-- price are untouched, and access runs until ends_at.
CREATE OR REPLACE FUNCTION gymos.set_subscription_cancelled(target text,cancel boolean,reason text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE actor text:=current_setting('app.actor',true);
        platform boolean:=current_setting('app.platform',true)='1';
        current_license gymos.tenant_licenses%ROWTYPE;
BEGIN
 IF actor IS NULL OR actor='' THEN RAISE EXCEPTION 'cancel_forbidden' USING ERRCODE='42501'; END IF;
 IF NOT platform AND NOT EXISTS(SELECT 1 FROM gymos.tenant_memberships m
   WHERE m.tenant_id=target AND m.user_id=actor AND m.role='owner' AND NOT m.revoked)
 THEN RAISE EXCEPTION 'cancel_forbidden' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM gymos.tenants WHERE id=target FOR UPDATE;
 SELECT * INTO current_license FROM gymos.tenant_licenses WHERE tenant_id=target FOR UPDATE;
 IF current_license.tenant_id IS NULL THEN RAISE EXCEPTION 'cancel_unavailable' USING ERRCODE='P0001'; END IF;
 IF current_license.mode='perpetual' OR current_license.status<>'active' OR current_license.ends_at IS NULL
 THEN RAISE EXCEPTION 'cancel_unavailable' USING ERRCODE='P0001'; END IF;
 IF cancel AND current_license.cancelled_at IS NOT NULL THEN
   RETURN jsonb_build_object('cancelledAt',current_license.cancelled_at,'endsAt',current_license.ends_at);
 END IF;
 IF NOT cancel AND current_license.cancelled_at IS NULL THEN
   RETURN jsonb_build_object('cancelledAt',NULL,'endsAt',current_license.ends_at);
 END IF;
 UPDATE gymos.tenant_licenses
 SET cancelled_at=CASE WHEN cancel THEN clock_timestamp() ELSE NULL END,
     cancel_reason=CASE WHEN cancel THEN left(nullif(btrim(coalesce(reason,'')),''),500) ELSE NULL END,
     grace_until=CASE WHEN cancel THEN NULL ELSE ends_at+interval '3 days' END,
     revision=revision+1,updated_at=clock_timestamp()
 WHERE tenant_id=target
 RETURNING * INTO current_license;
 INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details)
 VALUES(gen_random_uuid()::text,actor,target,
        CASE WHEN cancel THEN 'license.cancelled' ELSE 'license.uncancelled' END,
        jsonb_build_object('endsAt',current_license.ends_at,'reason',current_license.cancel_reason));
 RETURN jsonb_build_object('cancelledAt',current_license.cancelled_at,'endsAt',current_license.ends_at);
END $$;
REVOKE ALL ON FUNCTION gymos.set_subscription_cancelled(text,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION gymos.set_subscription_cancelled(text,boolean,text) TO gymos_app;

-- The staff-sync guard is the one database write gate that read ends_at directly;
-- grace clubs keep working there too, cancelled clubs stop at ends_at.
CREATE OR REPLACE FUNCTION gymos.sync_tenant_staff() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,gymos AS $fn$
DECLARE tenant_key text; license_row gymos.tenant_licenses%ROWTYPE; staff_count integer;BEGIN
 SELECT id INTO tenant_key FROM gymos.tenants WHERE storage_key=NEW.owner_id;
 IF tenant_key IS NOT NULL THEN
  PERFORM id FROM gymos.tenants WHERE id=tenant_key FOR UPDATE;
  SELECT * INTO license_row FROM gymos.tenant_licenses WHERE tenant_id=tenant_key;
  IF NEW.revoked=0 AND (license_row.status<>'active' OR license_row.starts_at IS NULL OR license_row.starts_at>now()
     OR (license_row.mode<>'perpetual' AND (license_row.ends_at IS NULL
         OR (license_row.ends_at<=now() AND (license_row.cancelled_at IS NOT NULL
             OR coalesce(license_row.grace_until,license_row.ends_at+interval '3 days')<=now())))))
  THEN RAISE EXCEPTION 'licenseReadOnly' USING ERRCODE='42501';END IF;
  IF NEW.revoked=0 AND NOT EXISTS(SELECT 1 FROM gymos.tenant_memberships WHERE tenant_id=tenant_key AND user_id=NEW.user_id AND NOT revoked) THEN
   SELECT count(*) INTO staff_count FROM gymos.tenant_memberships WHERE tenant_id=tenant_key AND NOT revoked AND role<>'owner';
   IF staff_count>=(license_row.limits->>'staff')::integer THEN RAISE EXCEPTION 'staffLimit' USING ERRCODE='42501'; END IF;
  END IF;
  IF EXISTS(SELECT 1 FROM gymos.tenant_memberships WHERE tenant_id=tenant_key AND user_id=NEW.user_id AND role='owner' AND NOT revoked) THEN RAISE EXCEPTION 'owner_protected' USING ERRCODE='42501'; END IF;
  INSERT INTO gymos.tenant_memberships(tenant_id,user_id,role,branches,name,revoked) VALUES(tenant_key,NEW.user_id,NEW.role,gymos.safe_branches_json(NEW.branches),NEW.name,NEW.revoked<>0)
  ON CONFLICT(tenant_id,user_id) DO UPDATE SET role=excluded.role,branches=excluded.branches,name=excluded.name,revoked=excluded.revoked;
 END IF;RETURN NEW;END $fn$;
