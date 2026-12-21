-- Rollback for supabase/migrations/20261216235500_member_phone_code_signin.sql.
--
-- This file lives OUTSIDE supabase/migrations on purpose: both the test harness
-- and the migration runner apply every *.sql in that directory in name order, so
-- a rollback sitting there would run immediately after the migration it undoes.
--
-- Safe to run more than once and safe to run when nothing was applied: every
-- statement is guarded, so a partial apply is not a reason to stop.
DO $$
BEGIN
  IF to_regprocedure('gymos.member_login_code_recent(text,interval)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION gymos.member_login_code_recent(text,interval) FROM gymos_app';
  END IF;
  IF to_regprocedure('gymos.member_login_code_consume(text,text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION gymos.member_login_code_consume(text,text) FROM gymos_app';
  END IF;
  IF to_regprocedure('gymos.member_login_code_issue(text,text,text,text,text,integer,interval)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION gymos.member_login_code_issue(text,text,text,text,text,integer,interval) FROM gymos_app';
  END IF;
  IF to_regprocedure('gymos.member_phone_accounts(text)') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON FUNCTION gymos.member_phone_accounts(text) FROM gymos_app';
  END IF;
END $$;
DROP FUNCTION IF EXISTS gymos.member_login_code_recent(text,interval);
DROP FUNCTION IF EXISTS gymos.member_login_code_consume(text,text);
DROP FUNCTION IF EXISTS gymos.member_login_code_issue(text,text,text,text,text,integer,interval);
DROP FUNCTION IF EXISTS gymos.member_phone_accounts(text);
DROP TABLE IF EXISTS gymos.member_login_codes;
