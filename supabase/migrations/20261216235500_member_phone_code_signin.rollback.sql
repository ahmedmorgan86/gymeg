-- Rollback for 20261216235500_member_phone_code_signin.sql.
-- One statement set, safe to run in this order: the functions go first so
-- nothing can call a table that is about to disappear.
REVOKE ALL ON FUNCTION gymos.member_login_code_recent(text,interval) FROM gymos_app;
REVOKE ALL ON FUNCTION gymos.member_login_code_consume(text,text) FROM gymos_app;
REVOKE ALL ON FUNCTION gymos.member_login_code_issue(text,text,text,text,text,integer,interval) FROM gymos_app;
REVOKE ALL ON FUNCTION gymos.member_phone_accounts(text) FROM gymos_app;
DROP FUNCTION IF EXISTS gymos.member_login_code_recent(text,interval);
DROP FUNCTION IF EXISTS gymos.member_login_code_consume(text,text);
DROP FUNCTION IF EXISTS gymos.member_login_code_issue(text,text,text,text,text,integer,interval);
DROP FUNCTION IF EXISTS gymos.member_phone_accounts(text);
DROP TABLE IF EXISTS gymos.member_login_codes;
