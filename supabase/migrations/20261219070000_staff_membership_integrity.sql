-- Staff rows must never outlive the auth account they point at, and the app role must be able
-- to test that without being granted the auth schema.
--
-- Two defects this closes:
--   1. Deleting an account left rows in gymos.tenant_memberships and gymos.gym_access with no
--      auth.users row behind them. Those rows are listed in the team screen and counted as staff
--      seats, so a club showed a phantom member and one seat was held by nobody.
--   2. The team screen could not clear such a row: its revoke path only touched gym_access, so a
--      member of a licensed club (whose staff live in tenant_memberships) got 404 and nothing
--      changed.
--
-- The trigger keeps the invariant for future deletions; the helper lets the app filter rows that
-- already existed when the trigger was installed.

create or replace function gymos.auth_user_exists(p_user text) returns boolean
language sql stable security definer set search_path=pg_catalog,auth as $$
  select exists(select 1 from auth.users u where u.id::text = p_user)
$$;
revoke all on function gymos.auth_user_exists(text) from public;
grant execute on function gymos.auth_user_exists(text) to gymos_app;

create or replace function gymos.drop_staff_rows() returns trigger
language plpgsql security definer set search_path=pg_catalog,gymos as $$
begin
  -- Staff rows go with the account. An owner row stays only when it is the club's last owner:
  -- a club must never be left ownerless by a deleted auth account, and the app filters rows
  -- without an auth user out of lists and seat counts anyway.
  delete from gymos.tenant_memberships m
   where m.user_id = old.id::text
     and (m.role <> 'owner'
          or exists (select 1 from gymos.tenant_memberships o
                      where o.tenant_id = m.tenant_id and o.role = 'owner'
                        and not o.revoked and o.user_id <> m.user_id));
  delete from gymos.gym_access where user_id = old.id::text;
  return old;
end $$;
revoke all on function gymos.drop_staff_rows() from public;
drop trigger if exists drop_staff_rows on auth.users;
create trigger drop_staff_rows after delete on auth.users
  for each row execute function gymos.drop_staff_rows();
