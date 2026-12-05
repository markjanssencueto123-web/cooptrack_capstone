-- Apply in the Supabase SQL Editor after schema.sql.
-- Adds first-login password setup and the server privileges used by the
-- admin-only member credential provisioning endpoint.
alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

grant usage on schema public to service_role;

grant select on public.profiles, public.members, public.membership_applications,
  public.account_entries, public.deposit_notices, public.loans,
  public.transaction_logs, public.announcements
  to service_role;

grant insert on public.profiles, public.transaction_logs to service_role;
grant update (must_change_password) on public.profiles to service_role;
grant update (auth_user_id) on public.members to service_role;

create or replace function public.complete_initial_password_setup(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
    set must_change_password = false
    where id = p_user_id and must_change_password;
  if not found then raise exception 'Initial password setup is not pending'; end if;
  insert into public.transaction_logs (member_id, actor_id, category, action, description)
  select member_id, p_user_id, 'MEMBERSHIP', 'INITIAL_PASSWORD_CHANGED',
    'Member completed the required initial password change.'
  from public.profiles
  where id = p_user_id;
end;
$$;

revoke all on function public.complete_initial_password_setup(uuid) from public, anon, authenticated;
grant execute on function public.complete_initial_password_setup(uuid) to service_role;
