create extension if not exists pgcrypto;

create type public.coop_role as enum ('member', 'treasurer', 'secretary', 'chairperson', 'admin');
create type public.member_classification as enum ('regular', 'contributing_farmer');
create type public.loan_status as enum ('pending', 'rejected', 'active_debt', 'partly_paid', 'fully_paid');

create sequence public.member_code_sequence start 1;

create table public.members (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  member_code text unique not null,
  full_name text not null,
  email text not null,
  phone text not null default '',
  address text not null default '',
  farm_details text not null default '',
  classification public.member_classification not null,
  membership_fee_paid boolean not null default false,
  membership_fee_amount numeric(12,2) not null default 0 check (membership_fee_amount >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index members_email_lower_idx on public.members (lower(email));

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  member_id uuid references public.members(id) on delete set null,
  role public.coop_role not null default 'member',
  must_change_password boolean not null default false,
  full_name text not null default '',
  email text not null,
  created_at timestamptz not null default now()
);

create table public.membership_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  phone text not null default '',
  address text not null,
  farm_details text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index membership_applications_pending_email_idx
  on public.membership_applications (lower(email)) where status = 'pending';
create index membership_applications_pending_created_idx
  on public.membership_applications (created_at desc) where status = 'pending';

create table public.account_entries (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  account_type text not null check (account_type in ('savings', 'share_capital', 'membership_fee')),
  amount numeric(12,2) not null check (amount > 0),
  reference text not null,
  posted_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);
create index account_entries_member_created_idx on public.account_entries (member_id, created_at);

create table public.deposit_notices (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  account_type text not null check (account_type in ('savings', 'share_capital')),
  amount numeric(12,2) not null check (amount > 0),
  note text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  verified_by uuid references auth.users(id),
  verified_at timestamptz,
  reference text,
  created_at timestamptz not null default now()
);
create index deposit_notices_pending_created_idx
  on public.deposit_notices (created_at) where status = 'pending';

create table public.loans (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.members(id),
  principal numeric(12,2) not null check (principal between 1000 and 100000),
  term_days integer not null check (term_days in (30, 60, 90, 120, 180)),
  purpose text not null,
  interest numeric(12,2) not null check (interest >= 0),
  total_payable numeric(12,2) not null check (total_payable >= principal),
  amount_paid numeric(12,2) not null default 0 check (amount_paid >= 0),
  status public.loan_status not null default 'pending',
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  check (amount_paid <= total_payable)
);
create index loans_member_created_idx on public.loans (member_id, created_at desc);

create table public.loan_payments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references public.loans(id),
  amount numeric(12,2) not null check (amount > 0),
  reference text not null,
  verified_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

create table public.transaction_logs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.members(id),
  actor_id uuid references auth.users(id),
  category text not null check (category in ('DEPOSIT', 'LOAN', 'PAYMENT', 'MEMBERSHIP')),
  action text not null,
  description text not null,
  amount numeric(12,2),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index transaction_logs_member_created_idx on public.transaction_logs (member_id, created_at desc);
create index transaction_logs_created_idx on public.transaction_logs (created_at desc);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  published boolean not null default false,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create or replace function public.reject_ledger_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Financial and audit records are append-only.';
end;
$$;
create trigger account_entries_append_only before update or delete on public.account_entries
for each row execute function public.reject_ledger_mutation();
create trigger loan_payments_append_only before update or delete on public.loan_payments
for each row execute function public.reject_ledger_mutation();
create trigger transaction_logs_append_only before update or delete on public.transaction_logs
for each row execute function public.reject_ledger_mutation();

create or replace function public.is_coop_officer()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role in ('treasurer', 'secretary', 'chairperson', 'admin')
  );
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger members_touch_updated_at before update on public.members
for each row execute function public.touch_updated_at();

create or replace function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  linked_member_id uuid;
begin
  select id into linked_member_id from public.members where lower(email) = lower(new.email) limit 1;
  insert into public.profiles (id, member_id, role, full_name, email)
  values (new.id, linked_member_id, 'member', coalesce(new.raw_user_meta_data->>'full_name', ''), coalesce(new.email, ''));
  if linked_member_id is not null then
    update public.members set auth_user_id = new.id where id = linked_member_id;
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.create_profile_for_auth_user();

create or replace function public.submit_membership_application(
  p_full_name text, p_email text, p_phone text, p_address text, p_farm_details text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare application_id uuid;
begin
  if exists (select 1 from public.members where lower(email) = lower(trim(p_email))) then
    raise exception using errcode = '23505', message = 'A member record already uses this email.';
  end if;
  insert into public.membership_applications (full_name, email, phone, address, farm_details)
  values (trim(p_full_name), lower(trim(p_email)), coalesce(trim(p_phone), ''), trim(p_address), coalesce(trim(p_farm_details), ''))
  returning id into application_id;
  insert into public.transaction_logs (category, action, description, metadata)
  values ('MEMBERSHIP', 'APPLICATION_SUBMITTED', 'Prospective member submitted an application.',
    jsonb_build_object('application_id', application_id, 'applicant_name', trim(p_full_name), 'applicant_email', lower(trim(p_email))));
  return application_id;
end;
$$;

create or replace function public.approve_membership_application(
  p_application_id uuid, p_classification public.member_classification, p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare application_row public.membership_applications%rowtype;
        member_id_value uuid;
        member_code_value text;
        linked_profile_id uuid;
begin
  select * into application_row from public.membership_applications where id = p_application_id for update;
  if not found or application_row.status <> 'pending' then
    raise exception 'Application is not pending review';
  end if;
  member_code_value := 'NPRO-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.member_code_sequence')::text, 4, '0');
  insert into public.members (member_code, full_name, email, phone, address, farm_details, classification)
  values (member_code_value, application_row.full_name, application_row.email, application_row.phone, application_row.address, application_row.farm_details, p_classification)
  returning id into member_id_value;
  select id into linked_profile_id from public.profiles where lower(email) = lower(application_row.email) limit 1;
  if linked_profile_id is not null then
    update public.members set auth_user_id = linked_profile_id where id = member_id_value;
    update public.profiles set member_id = member_id_value where id = linked_profile_id;
  end if;
  update public.membership_applications
    set status = 'approved', reviewed_by = p_actor_id, reviewed_at = now()
    where id = p_application_id;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, metadata)
  values (member_id_value, p_actor_id, 'MEMBERSHIP', 'MEMBERSHIP_APPROVED', 'Membership application approved and member record created.', jsonb_build_object('member_code', member_code_value, 'classification', p_classification));
  return member_id_value;
end;
$$;

create or replace function public.create_loan_application(
  p_member_id uuid, p_principal numeric, p_term_days integer, p_purpose text, p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare loan_id_value uuid;
        interest_value numeric(12,2);
begin
  if p_principal < 1000 or p_principal > 100000 or p_term_days not in (30, 60, 90, 120, 180) then
    raise exception 'Invalid loan principal or term';
  end if;
  interest_value := round((p_term_days * p_principal * 0.02) / 30, 2);
  insert into public.loans (member_id, principal, term_days, purpose, interest, total_payable)
  values (p_member_id, p_principal, p_term_days, trim(p_purpose), interest_value, p_principal + interest_value)
  returning id into loan_id_value;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (p_member_id, p_actor_id, 'LOAN', 'LOAN_APPLICATION_SUBMITTED', 'Member submitted a loan application for officer review.', p_principal, jsonb_build_object('loan_id', loan_id_value, 'interest', interest_value, 'term_days', p_term_days));
  return loan_id_value;
end;
$$;

create or replace function public.review_loan_application(
  p_loan_id uuid, p_approved boolean, p_reason text, p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare loan_row public.loans%rowtype;
        next_status public.loan_status;
begin
  select * into loan_row from public.loans where id = p_loan_id for update;
  if not found or loan_row.status <> 'pending' then
    raise exception 'Loan is not pending review';
  end if;
  next_status := case when p_approved then 'active_debt'::public.loan_status else 'rejected'::public.loan_status end;
  update public.loans set status = next_status, reviewed_by = p_actor_id, reviewed_at = now(), review_note = p_reason where id = p_loan_id;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (loan_row.member_id, p_actor_id, 'LOAN', case when p_approved then 'LOAN_APPROVED' else 'LOAN_REJECTED' end,
    case when p_approved then 'Loan application approved; disbursement is handled in person.' else 'Loan application rejected.' end,
    case when p_approved then loan_row.principal else null end, jsonb_build_object('loan_id', p_loan_id, 'reason', p_reason));
  return p_loan_id;
end;
$$;

create or replace function public.create_deposit_notice(
  p_member_id uuid, p_account_type text, p_amount numeric, p_note text, p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare notice_id_value uuid;
begin
  if p_account_type not in ('savings', 'share_capital') or p_amount <= 0 then
    raise exception 'Invalid deposit notice';
  end if;
  insert into public.deposit_notices (member_id, account_type, amount, note)
  values (p_member_id, p_account_type, p_amount, trim(p_note))
  returning id into notice_id_value;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (p_member_id, p_actor_id, 'DEPOSIT', 'DEPOSIT_NOTICE_SUBMITTED', 'Member submitted a deposit notice; no funds have been posted.', p_amount, jsonb_build_object('notice_id', notice_id_value, 'account_type', p_account_type));
  return notice_id_value;
end;
$$;

create or replace function public.verify_deposit_notice(p_notice_id uuid, p_reference text, p_actor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare notice_row public.deposit_notices%rowtype;
        entry_id_value uuid;
begin
  select * into notice_row from public.deposit_notices where id = p_notice_id for update;
  if not found or notice_row.status <> 'pending' then
    raise exception 'Deposit notice is not pending verification';
  end if;
  insert into public.account_entries (member_id, account_type, amount, reference, posted_by)
  values (notice_row.member_id, notice_row.account_type, notice_row.amount, trim(p_reference), p_actor_id)
  returning id into entry_id_value;
  update public.deposit_notices set status = 'verified', verified_by = p_actor_id, verified_at = now(), reference = trim(p_reference) where id = p_notice_id;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (notice_row.member_id, p_actor_id, 'DEPOSIT', 'DEPOSIT_VERIFIED', 'In-person cash deposit verified and posted to member ledger.', notice_row.amount, jsonb_build_object('notice_id', p_notice_id, 'entry_id', entry_id_value, 'account_type', notice_row.account_type, 'reference', trim(p_reference)));
  return entry_id_value;
end;
$$;

create or replace function public.record_loan_payment(p_loan_id uuid, p_amount numeric, p_reference text, p_actor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare loan_row public.loans%rowtype;
        payment_id_value uuid;
        new_amount_paid numeric(12,2);
        new_status public.loan_status;
begin
  select * into loan_row from public.loans where id = p_loan_id for update;
  if not found or loan_row.status not in ('active_debt', 'partly_paid') then
    raise exception 'Loan is not accepting repayments';
  end if;
  if p_amount <= 0 or p_amount > loan_row.total_payable - loan_row.amount_paid then
    raise exception 'Repayment must be greater than zero and cannot exceed the remaining balance';
  end if;
  insert into public.loan_payments (loan_id, amount, reference, verified_by)
  values (p_loan_id, p_amount, trim(p_reference), p_actor_id)
  returning id into payment_id_value;
  new_amount_paid := loan_row.amount_paid + p_amount;
  new_status := case when new_amount_paid = loan_row.total_payable then 'fully_paid'::public.loan_status else 'partly_paid'::public.loan_status end;
  update public.loans set amount_paid = new_amount_paid, status = new_status where id = p_loan_id;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (loan_row.member_id, p_actor_id, 'PAYMENT', 'LOAN_REPAYMENT_POSTED', 'Over-the-counter loan repayment verified and posted.', p_amount,
    jsonb_build_object('loan_id', p_loan_id, 'payment_id', payment_id_value, 'remaining_balance', loan_row.total_payable - new_amount_paid, 'status', new_status, 'reference', trim(p_reference)));
  return payment_id_value;
end;
$$;

create or replace function public.verify_membership_fee(p_member_id uuid, p_amount numeric, p_reference text, p_actor_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare entry_id_value uuid;
        member_row public.members%rowtype;
begin
  select * into member_row from public.members where id = p_member_id for update;
  if not found then raise exception 'Member not found'; end if;
  if member_row.membership_fee_paid then raise exception 'Membership fee has already been verified'; end if;
  if p_amount <= 0 then raise exception 'Membership fee amount must be greater than zero'; end if;
  insert into public.account_entries (member_id, account_type, amount, reference, posted_by)
  values (p_member_id, 'membership_fee', p_amount, trim(p_reference), p_actor_id)
  returning id into entry_id_value;
  update public.members set membership_fee_paid = true, membership_fee_amount = p_amount where id = p_member_id;
  insert into public.transaction_logs (member_id, actor_id, category, action, description, amount, metadata)
  values (p_member_id, p_actor_id, 'MEMBERSHIP', 'MEMBERSHIP_FEE_VERIFIED', 'In-person membership fee verified and recorded.', p_amount, jsonb_build_object('entry_id', entry_id_value, 'reference', trim(p_reference)));
  return entry_id_value;
end;
$$;

create or replace function public.update_member_contact(
  p_member_id uuid, p_phone text, p_address text, p_farm_details text, p_actor_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.members
    set phone = coalesce(p_phone, phone),
        address = coalesce(p_address, address),
        farm_details = coalesce(p_farm_details, farm_details)
    where id = p_member_id;
  if not found then raise exception 'Member not found'; end if;
  insert into public.transaction_logs (member_id, actor_id, category, action, description)
  values (p_member_id, p_actor_id, 'MEMBERSHIP', 'PROFILE_UPDATED', 'Member updated contact or farm details.');
  return p_member_id;
end;
$$;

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

alter table public.members enable row level security;
alter table public.profiles enable row level security;
alter table public.membership_applications enable row level security;
alter table public.account_entries enable row level security;
alter table public.deposit_notices enable row level security;
alter table public.loans enable row level security;
alter table public.loan_payments enable row level security;
alter table public.transaction_logs enable row level security;
alter table public.announcements enable row level security;

create policy "Profiles can be read by account owner or officers" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_coop_officer());
create policy "Members can read their own member record" on public.members
  for select to authenticated using (auth_user_id = auth.uid() or public.is_coop_officer());
create policy "Applicants can read their own linked deposit notices" on public.deposit_notices
  for select to authenticated using (member_id in (select member_id from public.profiles where id = auth.uid()) or public.is_coop_officer());
create policy "Members can read their own account entries" on public.account_entries
  for select to authenticated using (member_id in (select member_id from public.profiles where id = auth.uid()) or public.is_coop_officer());
create policy "Members can read their own loans" on public.loans
  for select to authenticated using (member_id in (select member_id from public.profiles where id = auth.uid()) or public.is_coop_officer());
create policy "Members can read their own repayments" on public.loan_payments
  for select to authenticated using (loan_id in (select id from public.loans where member_id in (select member_id from public.profiles where id = auth.uid())) or public.is_coop_officer());
create policy "Members can read their own audit rows" on public.transaction_logs
  for select to authenticated using (member_id in (select member_id from public.profiles where id = auth.uid()) or public.is_coop_officer());
create policy "Officers can read membership applications" on public.membership_applications
  for select to authenticated using (public.is_coop_officer());
create policy "Published announcements are public" on public.announcements
  for select to anon, authenticated using (published);

revoke all on public.profiles, public.members, public.membership_applications, public.account_entries,
  public.deposit_notices, public.loans, public.loan_payments, public.transaction_logs, public.announcements
  from anon, authenticated;
grant select on public.profiles, public.members, public.membership_applications, public.account_entries,
  public.deposit_notices, public.loans, public.loan_payments, public.transaction_logs, public.announcements
  to authenticated;
grant select on public.announcements to anon;
grant usage on schema public to service_role;
grant select on public.profiles, public.members, public.membership_applications, public.account_entries,
  public.deposit_notices, public.loans, public.transaction_logs, public.announcements
  to service_role;
grant insert on public.profiles to service_role;
grant update (must_change_password) on public.profiles to service_role;
grant update (auth_user_id) on public.members to service_role;
grant insert on public.transaction_logs to service_role;
grant execute on function public.is_coop_officer() to authenticated;

revoke all on function public.submit_membership_application(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.approve_membership_application(uuid, public.member_classification, uuid) from public, anon, authenticated;
revoke all on function public.create_loan_application(uuid, numeric, integer, text, uuid) from public, anon, authenticated;
revoke all on function public.review_loan_application(uuid, boolean, text, uuid) from public, anon, authenticated;
revoke all on function public.create_deposit_notice(uuid, text, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.verify_deposit_notice(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.record_loan_payment(uuid, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.verify_membership_fee(uuid, numeric, text, uuid) from public, anon, authenticated;
revoke all on function public.update_member_contact(uuid, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.complete_initial_password_setup(uuid) from public, anon, authenticated;
grant execute on function public.submit_membership_application(text, text, text, text, text) to service_role;
grant execute on function public.approve_membership_application(uuid, public.member_classification, uuid) to service_role;
grant execute on function public.create_loan_application(uuid, numeric, integer, text, uuid) to service_role;
grant execute on function public.review_loan_application(uuid, boolean, text, uuid) to service_role;
grant execute on function public.create_deposit_notice(uuid, text, numeric, text, uuid) to service_role;
grant execute on function public.verify_deposit_notice(uuid, text, uuid) to service_role;
grant execute on function public.record_loan_payment(uuid, numeric, text, uuid) to service_role;
grant execute on function public.verify_membership_fee(uuid, numeric, text, uuid) to service_role;
grant execute on function public.update_member_contact(uuid, text, text, text, uuid) to service_role;
grant execute on function public.complete_initial_password_setup(uuid) to service_role;

