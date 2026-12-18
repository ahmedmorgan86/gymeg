-- Whether an address already has an account, answered by the database the app already has.
--
-- Supabase Auth answers a duplicate sign-up in more than one shape, and on the live project a
-- confirmed address came back as a plain success with a "confirmation sent" message: a false
-- confirmation for someone who already has an account, and a "new account signup" alert to the
-- platform owner for an account that was never created (18 December 2026).
--
-- The screen only needs one answer — does this address have an account — so it is read here,
-- from auth.users, through a function the application role is allowed to run. The function is
-- security definer because gymos_app has no reason to read the auth schema directly, and it
-- returns a boolean only: no address, no user id, nothing else leaves the call.
create or replace function gymos.auth_email_exists(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, auth as $$
  select exists(select 1 from auth.users where lower(email) = lower(p_email));
$$;
revoke all on function gymos.auth_email_exists(text) from public;
grant execute on function gymos.auth_email_exists(text) to gymos_app;
