-- The free trial is 14 days, not 30.
--
-- The length is not decided by the copy: starting a trial calls gymos.start_public_trial, and that
-- function sets ends_at itself (expires:=started+interval '720 hours', 20261020192657). There is a
-- second place with the same number: the CHECK on gymos.trial_claims, ends_at = starts_at +
-- interval '720 hours'. Changing only the function makes the INSERT into trial_claims fail the
-- check, so the trial cannot start at all - both have to change together, which is what this
-- migration does and nothing else.
--
-- The CHECK is added NOT VALID on purpose. trial_claims holds rows from clubs that were created,
-- tested and deleted; their ends_at is still starts_at + 720 hours, and a plain ADD CONSTRAINT would
-- reject them. NOT VALID enforces the new rule on every row written from now on and leaves the old
-- rows exactly as they are: rewriting them to 336 hours would change the history of clubs that no
-- longer exist to satisfy a constraint. Whether those rows are corrected or left as history is a
-- separate decision, made with the list of them in hand, not by this migration.
--
-- The old migration stays in place and is not edited: migrations are history.
--
-- Order: the deploy pipeline applies every migration on the next deploy (standby-refresh.sh calls
-- apply-migrations.sh), so merging this file IS applying it on the first deploy that follows. It must
-- therefore not be merged until the copy that says 14 days is live: while the two disagree only one
-- direction is safe - a site that says 14 while the database grants 30 gives a customer more than we
-- promised, a site that says 30 while the database grants 14 breaks a promise. Merge after the copy
-- is live, never before.

CREATE OR REPLACE FUNCTION gymos.start_public_trial(target text) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,gymos AS $$
DECLARE actor text:=current_setting('app.actor',true); current_license gymos.tenant_licenses%ROWTYPE;
 started timestamptz:=clock_timestamp(); expires timestamptz;
BEGIN
 IF actor IS NULL OR actor='' OR NOT EXISTS(SELECT 1 FROM gymos.tenants t
 JOIN gymos.tenant_memberships m ON m.tenant_id=t.id
 WHERE t.id=target AND t.created_by=actor AND m.user_id=actor AND m.role='owner' AND NOT m.revoked)
 THEN RAISE EXCEPTION 'trial_forbidden' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('public-trial:'||actor,0));
 PERFORM 1 FROM gymos.tenants WHERE id=target FOR UPDATE;
 SELECT * INTO current_license FROM gymos.tenant_licenses WHERE tenant_id=target FOR UPDATE;
 IF EXISTS(SELECT 1 FROM gymos.trial_claims WHERE owner_id=actor OR tenant_id=target)
 THEN RAISE EXCEPTION 'trial_used' USING ERRCODE='P0001'; END IF;
 IF current_license.tenant_id IS NULL OR current_license.status<>'pending' OR current_license.starts_at IS NOT NULL
 THEN RAISE EXCEPTION 'trial_unavailable' USING ERRCODE='P0001'; END IF;
 expires:=started+interval '336 hours';
 INSERT INTO gymos.trial_claims VALUES(actor,target,started,expires);
 UPDATE gymos.tenant_licenses SET mode='trial',status='active',starts_at=started,ends_at=expires,
 maintenance_until=NULL,limits='{"branches":1,"members":1000,"staff":5}',revision=revision+1,updated_at=started
 WHERE tenant_id=target;
 INSERT INTO gymos.commercial_audit(id,actor,tenant_id,action,details)
 VALUES(gen_random_uuid()::text,actor,target,'trial.started',jsonb_build_object('startsAt',started,'endsAt',expires));
 RETURN jsonb_build_object('startsAt',started,'endsAt',expires);
END $$;

-- Drop the old CHECK and re-add it at 336 hours, not valid, so the three historical rows survive.
ALTER TABLE gymos.trial_claims DROP CONSTRAINT trial_claims_check;
ALTER TABLE gymos.trial_claims ADD CONSTRAINT trial_claims_check
 CHECK(ends_at=starts_at+interval '336 hours') NOT VALID;
