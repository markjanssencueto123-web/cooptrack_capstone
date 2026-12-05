-- ============================================================
-- COOPTRACK v3 migration — member savings self-service
-- Run in the Supabase SQL Editor AFTER migration_v2.sql.
-- ============================================================

-- ── 1. member_add_savings ──────────────────────────────────────────────────
-- Member directly adds to their savings balance.
-- Posts an account_entry and logs the transaction.
create or replace function public.member_add_savings(
  p_member_id uuid,
  p_amount    numeric,
  p_note      text,
  p_actor_id  uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry_id uuid;
begin
  if p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;

  -- Confirm member exists
  if not exists (select 1 from public.members where id = p_member_id) then
    raise exception 'Member not found';
  end if;

  insert into public.account_entries
    (member_id, account_type, amount, reference, posted_by)
  values
    (p_member_id, 'savings', p_amount, 'Self-service deposit: ' || trim(p_note), p_actor_id)
  returning id into v_entry_id;

  insert into public.transaction_logs
    (member_id, actor_id, category, action, description, amount, metadata)
  values
    (p_member_id, p_actor_id, 'DEPOSIT', 'SAVINGS_SELF_DEPOSIT',
     'Member added to savings balance: ' || trim(p_note),
     p_amount,
     jsonb_build_object('entry_id', v_entry_id, 'note', trim(p_note)));

  return v_entry_id;
end;
$$;

-- ── 2. member_withdraw_savings ─────────────────────────────────────────────
-- Member withdraws from savings. Posts a negative account_entry.
create or replace function public.member_withdraw_savings(
  p_member_id uuid,
  p_amount    numeric,
  p_reason    text,
  p_actor_id  uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_balance numeric;
  v_log_id          uuid;
begin
  if p_amount <= 0 then
    raise exception 'Withdrawal amount must be greater than zero';
  end if;

  -- Calculate current savings balance
  select coalesce(sum(amount), 0)
  into v_current_balance
  from public.account_entries
  where member_id = p_member_id
    and account_type = 'savings';

  if v_current_balance < p_amount then
    raise exception 'Insufficient savings balance. Available: ₱%', round(v_current_balance, 2);
  end if;

  -- Post a negative entry (debit)
  insert into public.account_entries
    (member_id, account_type, amount, reference, posted_by)
  values
    (p_member_id, 'savings', -p_amount, 'Withdrawal: ' || trim(p_reason), p_actor_id);

  insert into public.transaction_logs
    (member_id, actor_id, category, action, description, amount, metadata)
  values
    (p_member_id, p_actor_id, 'DEPOSIT', 'SAVINGS_WITHDRAWAL',
     'Member withdrew from savings: ' || trim(p_reason),
     p_amount,
     jsonb_build_object('reason', trim(p_reason), 'balance_before', v_current_balance))
  returning id into v_log_id;

  return v_log_id;
end;
$$;

-- ── 3. member_pay_loan_from_savings ───────────────────────────────────────
-- Deducts from savings and posts as a loan repayment atomically.
create or replace function public.member_pay_loan_from_savings(
  p_member_id uuid,
  p_loan_id   uuid,
  p_amount    numeric,
  p_actor_id  uuid
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_loan            public.loans%rowtype;
  v_current_savings numeric;
  v_remaining       numeric;
  v_new_paid        numeric;
  v_new_status      public.loan_status;
  v_payment_id      uuid;
begin
  if p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  -- Lock the loan row
  select * into v_loan from public.loans where id = p_loan_id for update;
  if not found then
    raise exception 'Loan not found';
  end if;
  if v_loan.member_id <> p_member_id then
    raise exception 'Loan does not belong to this member';
  end if;
  if v_loan.status not in ('active_debt', 'partly_paid') then
    raise exception 'Loan is not accepting repayments';
  end if;

  v_remaining := v_loan.total_payable - v_loan.amount_paid;
  if p_amount > v_remaining then
    raise exception 'Payment of ₱% exceeds the remaining loan balance of ₱%',
      round(p_amount, 2), round(v_remaining, 2);
  end if;

  -- Check savings balance
  select coalesce(sum(amount), 0)
  into v_current_savings
  from public.account_entries
  where member_id = p_member_id
    and account_type = 'savings';

  if v_current_savings < p_amount then
    raise exception 'Insufficient savings balance. Available: ₱%', round(v_current_savings, 2);
  end if;

  -- Deduct from savings
  insert into public.account_entries
    (member_id, account_type, amount, reference, posted_by)
  values
    (p_member_id, 'savings', -p_amount,
     'Loan payment ref ' || p_loan_id::text, p_actor_id);

  -- Record loan payment
  insert into public.loan_payments (loan_id, amount, reference, verified_by)
  values (p_loan_id, p_amount, 'Paid from member savings', p_actor_id)
  returning id into v_payment_id;

  -- Update loan balance
  v_new_paid := v_loan.amount_paid + p_amount;
  v_new_status := case
    when v_new_paid >= v_loan.total_payable then 'fully_paid'::public.loan_status
    else 'partly_paid'::public.loan_status
  end;

  update public.loans
  set amount_paid = v_new_paid, status = v_new_status
  where id = p_loan_id;

  -- Audit log
  insert into public.transaction_logs
    (member_id, actor_id, category, action, description, amount, metadata)
  values
    (p_member_id, p_actor_id, 'PAYMENT', 'LOAN_PAID_FROM_SAVINGS',
     'Loan repayment made from member savings balance.',
     p_amount,
     jsonb_build_object(
       'loan_id',          p_loan_id,
       'payment_id',       v_payment_id,
       'remaining_balance', v_loan.total_payable - v_new_paid,
       'loan_status',      v_new_status,
       'savings_before',   v_current_savings
     ));

  return v_payment_id;
end;
$$;

-- ── Permissions ────────────────────────────────────────────────────────────
revoke all on function public.member_add_savings(uuid, numeric, text, uuid)
  from public, anon, authenticated;
revoke all on function public.member_withdraw_savings(uuid, numeric, text, uuid)
  from public, anon, authenticated;
revoke all on function public.member_pay_loan_from_savings(uuid, uuid, numeric, uuid)
  from public, anon, authenticated;

grant execute on function public.member_add_savings(uuid, numeric, text, uuid)
  to service_role;
grant execute on function public.member_withdraw_savings(uuid, numeric, text, uuid)
  to service_role;
grant execute on function public.member_pay_loan_from_savings(uuid, uuid, numeric, uuid)
  to service_role;

-- Allow negative account_entries (savings debits).
-- The existing check (amount > 0) on account_entries blocks negatives —
-- drop it and replace with a less restrictive constraint.
alter table public.account_entries
  drop constraint if exists account_entries_amount_check;

alter table public.account_entries
  add constraint account_entries_amount_nonzero check (amount <> 0);
