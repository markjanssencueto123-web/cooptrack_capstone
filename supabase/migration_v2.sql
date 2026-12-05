-- ============================================================
-- COOPTRACK v2 migration
-- Run this in the Supabase SQL Editor (after schema.sql).
-- ============================================================

-- ── BOD Honorarium & Expenses table ────────────────────────────────────────
create table if not exists public.bod_honorarium (
  id          uuid primary key default gen_random_uuid(),
  recipient   text not null,
  role        text not null default '',
  amount      numeric(12,2) not null check (amount > 0),
  type        text not null default 'honorarium'
              check (type in ('honorarium', 'expense', 'allowance', 'other')),
  description text not null default '',
  period      text not null default '',
  recorded_by uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

alter table public.bod_honorarium enable row level security;

create policy "Officers can read honorarium records" on public.bod_honorarium
  for select to authenticated using (public.is_coop_officer());

create policy "Officers can insert honorarium records" on public.bod_honorarium
  for insert to authenticated with check (public.is_coop_officer());

grant select, insert on public.bod_honorarium to service_role;

-- ── Cooperative Papers / File Repository table ─────────────────────────────
create table if not exists public.cooperative_papers (
  id            uuid primary key default gen_random_uuid(),
  original_name text not null,
  mime_type     text not null default '',
  size          bigint not null default 0,
  category      text not null default 'general'
                check (category in ('general', 'minutes', 'financial', 'legal', 'photos', 'other')),
  description   text not null default '',
  storage_path  text,
  uploaded_by   uuid references auth.users(id),
  created_at    timestamptz not null default now()
);

alter table public.cooperative_papers enable row level security;

create policy "Officers can read papers" on public.cooperative_papers
  for select to authenticated using (public.is_coop_officer());

create policy "Officers can insert papers" on public.cooperative_papers
  for insert to authenticated with check (public.is_coop_officer());

create policy "Officers can delete papers" on public.cooperative_papers
  for delete to authenticated using (public.is_coop_officer());

grant select, insert, delete on public.cooperative_papers to service_role;

-- ── Allow officer PATCH/DELETE on announcements ────────────────────────────
-- (schema.sql only had SELECT; officers now need INSERT/UPDATE/DELETE)
grant insert, update, delete on public.announcements to service_role;

-- ── Treasurer: direct savings posting function ─────────────────────────────
create or replace function public.treasurer_post_savings(
  p_member_id uuid,
  p_amount    numeric,
  p_reference text,
  p_actor_id  uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare entry_id uuid;
begin
  if p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;

  insert into public.account_entries (member_id, account_type, amount, reference, posted_by)
  values (p_member_id, 'savings', p_amount, trim(p_reference), p_actor_id)
  returning id into entry_id;

  insert into public.transaction_logs
    (member_id, actor_id, category, action, description, amount, metadata)
  values
    (p_member_id, p_actor_id, 'DEPOSIT', 'SAVINGS_POSTED_BY_TREASURER',
     'Treasurer recorded over-the-counter savings deposit directly.',
     p_amount,
     jsonb_build_object('entry_id', entry_id, 'reference', trim(p_reference)));

  return entry_id;
end;
$$;

revoke all on function public.treasurer_post_savings(uuid, numeric, text, uuid)
  from public, anon, authenticated;
grant execute on function public.treasurer_post_savings(uuid, numeric, text, uuid)
  to service_role;

-- ── Supabase Storage bucket for cooperative papers ─────────────────────────
-- Run this once to create the private storage bucket.
-- (Alternatively create it via the Supabase Dashboard → Storage)
-- insert into storage.buckets (id, name, public)
-- values ('coop-papers', 'coop-papers', false)
-- on conflict (id) do nothing;

-- Allow service_role to manage the bucket (already has full access by default).
-- For authenticated RLS on storage.objects, the server uses service_role key
-- so no additional storage policies are needed beyond the existing defaults.
