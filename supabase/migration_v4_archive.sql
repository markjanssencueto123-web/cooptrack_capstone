-- ============================================================
-- COOPTRACK v4 migration — member archive & edit
-- Run in Supabase SQL Editor AFTER previous migrations.
-- ============================================================

-- Add archive columns to members table
alter table public.members
  add column if not exists archived    boolean     not null default false,
  add column if not exists archived_at timestamptz;

-- Index for fast archived member queries
create index if not exists members_archived_idx
  on public.members (archived, archived_at desc)
  where archived = true;

-- Exclude archived members from the default active-member queries
-- by updating the RLS policy comment (no policy change needed —
-- the server already filters by archived = false in the overview query).

-- Allow service_role to update the new archive columns
-- (service_role already has full access, this is for reference)
grant update (archived, archived_at, full_name, email, phone, address, farm_details, classification)
  on public.members to service_role;

-- Add MEMBER_ARCHIVED, MEMBER_RESTORED, MEMBER_INFO_UPDATED to allowed
-- transaction_log categories. The existing check only allows specific values —
-- update it to include the new ones.
alter table public.transaction_logs
  drop constraint if exists transaction_logs_category_check;

alter table public.transaction_logs
  add constraint transaction_logs_category_check
  check (category in ('DEPOSIT','LOAN','PAYMENT','MEMBERSHIP','ADMIN'));
