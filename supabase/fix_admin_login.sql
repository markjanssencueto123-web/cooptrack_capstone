-- Run in the Supabase SQL Editor after creating admin@admin.com
-- under Authentication > Users.

grant usage on schema public to service_role;

alter table public.profiles
  add column if not exists must_change_password boolean not null default false;

grant select on public.profiles, public.members, public.membership_applications,
  public.account_entries, public.deposit_notices, public.loans,
  public.transaction_logs, public.announcements
  to service_role;

grant insert on public.profiles to service_role;
grant update (must_change_password) on public.profiles to service_role;
grant update (auth_user_id) on public.members to service_role;
grant insert on public.transaction_logs to service_role;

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

do $$
declare
  admin_user auth.users%rowtype;
begin
  select * into admin_user
  from auth.users
  where lower(email) = lower('admin@admin.com')
  limit 1;

  if not found then
    raise exception 'Create admin@admin.com under Authentication > Users, then run this script again.';
  end if;

  insert into public.profiles (id, member_id, role, full_name, email)
  values (
    admin_user.id,
    null,
    'admin'::public.coop_role,
    coalesce(nullif(admin_user.raw_user_meta_data->>'full_name', ''), 'NProFaCo Administrator'),
    admin_user.email
  )
  on conflict (id) do update
  set role = 'admin',
      email = excluded.email,
      full_name = case
        when public.profiles.full_name = '' then excluded.full_name
        else public.profiles.full_name
      end;
end;
$$;
