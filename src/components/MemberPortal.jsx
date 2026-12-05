import { lazy, Suspense, useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, CircleDollarSign,
  HandCoins, Landmark, LogOut, MinusCircle, PiggyBank,
  PlusCircle, UserRound, Wallet,
} from 'lucide-react';
import LoanCalculator from './LoanCalculator.jsx';
import Modal from './Modal.jsx';

const SavingsChart = lazy(() => import('./SavingsChart.jsx'));

const money = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateStr = (v) => v ? new Date(v).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

function Metric({ title, value, note, icon: Icon, tone = 'green' }) {
  const tones = {
    green: 'bg-coop-100 text-coop-800',
    amber: 'bg-amber-100 text-amber-800',
    emerald: 'bg-emerald-100 text-emerald-800',
  };
  return (
    <article className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}><Icon size={17} /></span>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold text-slate-900">{money(value)}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </article>
  );
}

export default function MemberPortal({
  dashboard, onLoanSubmit, onDepositNotice, onProfileUpdate,
  onSavingsDeposit, onSavingsWithdraw, onPayLoanFromSavings,
  onSignOut, busy, onBack,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);   // old deposit notice
  const [savingsOpen, setSavingsOpen] = useState(false);   // add savings balance
  const [withdrawOpen, setWithdrawOpen] = useState(false); // withdraw savings
  const [payLoanOpen, setPayLoanOpen] = useState(false);   // pay loan from savings
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const member = dashboard.member || {};
  const profile = dashboard.profile || {};
  const transactions = dashboard.transactions || [];
  const loans = dashboard.loans || [];
  const savings = Number(dashboard.summary?.savings || 0);

  const name = member.full_name || profile.full_name || profile.email || 'Member';
  const classification = member.classification === 'regular'
    ? 'Regular Member'
    : member.classification === 'contributing_farmer'
      ? 'Contributing Farmer Member'
      : 'Pending classification';

  const activeLoan = loans.find((l) => ['active_debt', 'partly_paid'].includes(l.status));
  const loanBalance = activeLoan
    ? Number(activeLoan.total_payable) - Number(activeLoan.amount_paid || 0)
    : 0;

  const statusLabel = (s) => ({
    active_debt: 'Active Debt', partly_paid: 'Partly Paid',
    fully_paid: 'Fully Paid', pending: 'Pending Review', rejected: 'Rejected',
  }[s] || s);

  function openModal(setter) {
    setFormError('');
    setFormSuccess('');
    setter(true);
  }

  async function wrap(setter, action) {
    setFormBusy(true);
    setFormError('');
    try {
      await action();
      setter(false);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setFormBusy(false);
    }
  }

  // ── Deposit notice (existing) ──────────────────────────────────────────
  async function handleDepositNotice(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    await wrap(setDepositOpen, () =>
      onDepositNotice({ accountType: data.get('accountType'), amount: Number(data.get('amount')), note: data.get('note') })
    );
  }

  // ── Add savings balance ────────────────────────────────────────────────
  async function handleSavingsDeposit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    await wrap(setSavingsOpen, () =>
      onSavingsDeposit({ amount: Number(data.get('amount')), note: data.get('note') })
    );
  }

  // ── Withdraw savings ───────────────────────────────────────────────────
  async function handleWithdraw(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const amount = Number(data.get('amount'));
    if (amount > savings) { setFormError(`You only have ${money(savings)} in savings.`); return; }
    await wrap(setWithdrawOpen, () =>
      onSavingsWithdraw({ amount, reason: data.get('reason') })
    );
  }

  // ── Pay loan from savings ──────────────────────────────────────────────
  async function handlePayLoan(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const amount = Number(data.get('amount'));
    if (!activeLoan) { setFormError('No active loan found.'); return; }
    if (amount > savings) { setFormError(`You only have ${money(savings)} in savings.`); return; }
    if (amount > loanBalance) { setFormError(`Amount exceeds your loan balance of ${money(loanBalance)}.`); return; }
    await wrap(setPayLoanOpen, () =>
      onPayLoanFromSavings({ loanId: activeLoan.id, amount })
    );
  }

  // ── Profile update ─────────────────────────────────────────────────────
  async function handleProfile(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    await wrap(setProfileOpen, () =>
      onProfileUpdate({ phone: data.get('phone'), address: data.get('address'), farm_details: data.get('farm_details') })
    );
  }

  // ── Unlinked account screen ────────────────────────────────────────────
  if (!dashboard.member) {
    return (
      <div className="min-h-screen bg-slate-50">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <img src="/cooptrack-logo.png" alt="NProFaCo Logo" className="h-10 w-10 rounded-xl object-contain" />
              <div>
                <p className="font-display font-extrabold text-slate-900">COOPTRACK <span className="rounded-full bg-coop-100 px-2 py-0.5 text-[10px] text-coop-800">Member Portal</span></p>
                <p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p>
              </div>
            </div>
            <button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600"><LogOut size={15} /> Sign out</button>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <section className="rounded-2xl border border-amber-200 bg-white p-6 shadow-sm sm:p-8">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-900">Membership link pending</span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900">Welcome, {name}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">{dashboard.notice || 'Your login is not linked to an approved membership record.'}</p>
            <button onClick={onBack} className="mt-5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-coop-800 hover:bg-coop-50">Return to cooperative homepage</button>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={onBack} aria-label="Return to homepage" className="rounded-xl p-2 text-slate-500 hover:bg-coop-50 hover:text-coop-800"><ArrowLeft size={18} /></button>
            <div className="h-7 w-px bg-slate-200" />
            <img src="/cooptrack-logo.png" alt="NProFaCo Logo" className="h-10 w-10 rounded-xl object-contain" />
            <div>
              <p className="font-display font-extrabold text-slate-900">COOPTRACK <span className="rounded-full bg-coop-100 px-2 py-0.5 text-[10px] text-coop-800">Member Portal</span></p>
              <p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p>
            </div>
          </div>
          <button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-700">
            <LogOut size={15} /><span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {/* Member info bar */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-coop-700 to-coop-950 font-display text-xl font-extrabold text-white">
              {name.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">{name}</h1>
                <span className="rounded-full border border-coop-200 bg-coop-100 px-2.5 py-0.5 text-xs font-bold text-coop-800">{classification}</span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Member ID: <span className="font-mono font-semibold text-slate-700">{member.member_code || 'Not yet assigned'}</span>
                {member.address ? ` • ${member.address}` : ''}
              </p>
            </div>
          </div>
          <button onClick={() => openModal(setProfileOpen)} className="flex w-fit items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-coop-50">
            <UserRound size={15} className="text-coop-700" /> Update contact / farm details
          </button>
        </section>

        {dashboard.notice && <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{dashboard.notice}</div>}

        {/* KPI metrics */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric title="Paid-up share capital" value={dashboard.summary?.shareCapital} note="Verified member equity" icon={Landmark} />
          <Metric title="Regular savings" value={dashboard.summary?.savings} note={`Interest / dividends: ${money(dashboard.summary?.interest)}`} icon={PiggyBank} tone="emerald" />
          <Metric title="Outstanding loan" value={dashboard.summary?.loanBalance} note={activeLoan ? `Status: ${statusLabel(activeLoan.status)}` : 'No active loan balance'} icon={Wallet} tone="amber" />

          {/* Quick actions card */}
          <article className="flex flex-col justify-between rounded-2xl bg-gradient-to-br from-coop-800 to-coop-950 p-5 text-white shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-coop-100">Savings actions</p>
              <p className="mt-1 text-xs text-emerald-100">Balance: <span className="font-bold">{money(savings)}</span></p>
            </div>
            <div className="mt-4 flex flex-col gap-2">
              {/* ── ADD SAVINGS BALANCE ── */}
              <button
                onClick={() => openModal(setSavingsOpen)}
                className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-bold text-coop-900 hover:bg-coop-50 transition"
              >
                <PlusCircle size={14} /> Add savings balance
              </button>
              {/* ── WITHDRAW SAVINGS ── */}
              <button
                onClick={() => openModal(setWithdrawOpen)}
                disabled={savings <= 0}
                className="flex items-center gap-2 rounded-xl border border-white/30 px-3 py-2 text-xs font-bold text-white hover:bg-white/10 transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <MinusCircle size={14} /> Withdraw savings
              </button>
              {/* ── PAY LOAN FROM SAVINGS ── */}
              {activeLoan && savings > 0 && (
                <button
                  onClick={() => openModal(setPayLoanOpen)}
                  className="flex items-center gap-2 rounded-xl border border-emerald-300/40 bg-emerald-900/30 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-900/50 transition"
                >
                  <HandCoins size={14} /> Pay loan from savings
                </button>
              )}
              {/* ── DEPOSIT NOTICE (original) ── */}
              <button
                onClick={() => openModal(setDepositOpen)}
                className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-2 text-[11px] font-semibold text-white/70 hover:bg-white/10 transition"
              >
                <PlusCircle size={13} /> Deposit notice
              </button>
            </div>
          </article>
        </section>

        {/* Chart + Loan calculator */}
        <section className="grid gap-6 lg:grid-cols-12">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">Share capital & savings growth</h2>
                <p className="mt-1 text-xs text-slate-500">Cumulative verified deposits recorded to your member ledger.</p>
              </div>
              <button onClick={() => openModal(setSavingsOpen)} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-coop-200 bg-coop-50 px-3 py-2 text-[11px] font-bold text-coop-800">
                <PlusCircle size={14} /> Add savings
              </button>
            </div>
            <Suspense fallback={<div className="flex h-64 items-center justify-center text-xs text-slate-500">Loading savings chart…</div>}>
              <SavingsChart history={dashboard.savingsHistory || []} />
            </Suspense>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-center">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Membership fee</p>
                <p className="mt-1 text-sm font-bold text-coop-800">{member.membership_fee_paid ? 'Verified' : 'Pending verification'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Total equity + savings</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{money(Number(dashboard.summary?.shareCapital || 0) + Number(dashboard.summary?.savings || 0))}</p>
              </div>
            </div>
          </article>
          <div className="lg:col-span-5">
            <LoanCalculator onSubmit={onLoanSubmit} busy={busy} />
          </div>
        </section>

        {/* Loans + Transactions */}
        <section className="grid gap-6 lg:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">My loans & debt monitoring</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Payments are recorded after in-person receipt and treasurer verification.</p>
            {loans.length ? (
              <div className="space-y-3">
                {loans.map((loan) => (
                  <div key={loan.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-800">{loan.purpose || 'Cooperative loan'}</p>
                        <p className="mt-1 text-xs text-slate-500">{loan.term_days} days • {dateStr(loan.created_at)}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${loan.status === 'fully_paid' ? 'bg-emerald-100 text-emerald-800' : loan.status === 'rejected' ? 'bg-red-100 text-red-800' : loan.status === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-coop-100 text-coop-800'}`}>
                        {statusLabel(loan.status)}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                      <div><p className="text-slate-500">Principal</p><p className="mt-1 font-bold">{money(loan.principal)}</p></div>
                      <div><p className="text-slate-500">Total payable</p><p className="mt-1 font-bold">{money(loan.total_payable)}</p></div>
                      <div><p className="text-slate-500">Balance</p><p className="mt-1 font-bold text-coop-800">{money(Number(loan.total_payable) - Number(loan.amount_paid || 0))}</p></div>
                    </div>
                    {/* Pay from savings shortcut on the loan card */}
                    {['active_debt', 'partly_paid'].includes(loan.status) && savings > 0 && (
                      <button
                        onClick={() => openModal(setPayLoanOpen)}
                        className="mt-3 flex items-center gap-1.5 rounded-lg border border-coop-200 bg-coop-50 px-2.5 py-1.5 text-[11px] font-bold text-coop-800 hover:bg-coop-100 transition"
                      >
                        <HandCoins size={12} /> Pay from savings ({money(savings)} available)
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : <EmptyState text="No loan applications or loans are recorded yet." />}
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex items-start gap-3">
              <span className="rounded-xl bg-coop-100 p-2 text-coop-800"><CircleDollarSign size={19} /></span>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">Personal transaction history</h2>
                <p className="mt-1 text-xs text-slate-500">All savings, withdrawals, loan payments and deposit notices.</p>
              </div>
            </div>
            {transactions.length ? (
              <div className="max-h-[390px] space-y-2 overflow-y-auto pr-1">
                {transactions.map((entry) => (
                  <div key={entry.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 p-3">
                    <div className="flex items-start gap-2.5">
                      <span className={`mt-0.5 rounded-lg p-1.5 ${entry.action?.includes('WITHDRAW') ? 'bg-amber-50 text-amber-700' : entry.action?.includes('LOAN_PAID_FROM_SAVINGS') ? 'bg-blue-50 text-blue-700' : 'bg-coop-50 text-coop-800'}`}>
                        <ArrowUpRight size={14} />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{entry.description || entry.action}</p>
                        <p className="mt-1 text-[10px] text-slate-500">{dateStr(entry.created_at)}{entry.verified_by_name ? ` • ${entry.verified_by_name}` : ''}</p>
                        {entry.payment_status && (
                          <span className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.payment_status === 'Successful' ? 'bg-emerald-100 text-emerald-800' : entry.payment_status === 'Failed' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                            {entry.payment_status}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="whitespace-nowrap text-xs font-bold text-slate-700">{entry.amount ? money(entry.amount) : ''}</span>
                  </div>
                ))}
              </div>
            ) : <EmptyState text="Your verified transaction activity will appear here." />}
          </article>
        </section>

        <p className="flex items-center gap-2 rounded-xl border border-coop-100 bg-coop-50 px-4 py-3 text-xs leading-5 text-coop-950">
          <BadgeCheck size={16} className="shrink-0 text-coop-700" />
          COOPTRACK records all savings, withdrawals and payments. All transactions are timestamped and visible to cooperative officers.
        </p>
      </main>

      {/* ══ MODALS ══════════════════════════════════════════════════════════ */}

      {/* Add savings balance */}
      {savingsOpen && (
        <Modal title="Add Savings Balance" onClose={() => setSavingsOpen(false)}>
          <div className="mb-4 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-xs text-emerald-900">
            Adding savings directly updates your balance. This is recorded as a member savings deposit and is visible to cooperative officers.
          </div>
          <form className="space-y-4" onSubmit={handleSavingsDeposit}>
            <label className="block text-xs font-bold text-slate-700">
              Amount to add (₱)
              <input name="amount" required type="number" min="1" step="0.01" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-coop-600 focus:outline-none" placeholder="e.g. 500" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Note / source of funds
              <textarea name="note" required maxLength="300" rows="2" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-coop-600 focus:outline-none" placeholder="e.g. Monthly savings contribution" />
            </label>
            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
            <button disabled={formBusy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-60 hover:bg-coop-950 transition">
              {formBusy ? 'Processing…' : 'Add to savings'}
            </button>
          </form>
        </Modal>
      )}

      {/* Withdraw savings */}
      {withdrawOpen && (
        <Modal title="Withdraw Savings" onClose={() => setWithdrawOpen(false)}>
          <div className="mb-4 rounded-xl border border-amber-100 bg-amber-50 p-3 text-xs text-amber-900">
            Current savings balance: <strong>{money(savings)}</strong>. Withdrawal requests are recorded and visible to cooperative officers.
          </div>
          <form className="space-y-4" onSubmit={handleWithdraw}>
            <label className="block text-xs font-bold text-slate-700">
              Amount to withdraw (₱)
              <input name="amount" required type="number" min="1" max={savings} step="0.01" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-coop-600 focus:outline-none" placeholder={`Max: ${money(savings)}`} />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Reason for withdrawal
              <textarea name="reason" required maxLength="300" rows="2" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-coop-600 focus:outline-none" placeholder="e.g. Emergency expense" />
            </label>
            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
            <button disabled={formBusy} className="w-full rounded-xl bg-amber-700 py-3 text-sm font-bold text-white disabled:opacity-60 hover:bg-amber-800 transition">
              {formBusy ? 'Processing…' : 'Request withdrawal'}
            </button>
          </form>
        </Modal>
      )}

      {/* Pay loan from savings */}
      {payLoanOpen && activeLoan && (
        <Modal title="Pay Loan from Savings" onClose={() => setPayLoanOpen(false)}>
          <div className="mb-4 space-y-2">
            <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900">
              <p>Savings balance: <strong>{money(savings)}</strong></p>
              <p className="mt-1">Loan balance remaining: <strong>{money(loanBalance)}</strong></p>
              <p className="mt-1">Max you can pay: <strong>{money(Math.min(savings, loanBalance))}</strong></p>
            </div>
          </div>
          <form className="space-y-4" onSubmit={handlePayLoan}>
            <label className="block text-xs font-bold text-slate-700">
              Amount to pay (₱)
              <input
                name="amount"
                required
                type="number"
                min="1"
                max={Math.min(savings, loanBalance)}
                step="0.01"
                className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-coop-600 focus:outline-none"
                placeholder={`Max: ${money(Math.min(savings, loanBalance))}`}
              />
            </label>
            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
            <button disabled={formBusy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-60 hover:bg-coop-950 transition">
              {formBusy ? 'Processing…' : 'Pay loan from savings'}
            </button>
          </form>
        </Modal>
      )}

      {/* Deposit notice (original) */}
      {depositOpen && (
        <Modal title="Log a deposit notice" onClose={() => setDepositOpen(false)}>
          <p className="mb-4 text-sm leading-6 text-slate-600">This is a notice that you intend to pay in person. It does not change your balance until verified by an officer.</p>
          <form className="space-y-4" onSubmit={handleDepositNotice}>
            <label className="block text-xs font-bold text-slate-700">
              Account type
              <select name="accountType" required className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="savings">Regular Savings</option>
                <option value="share_capital">Share Capital</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Expected amount (₱)
              <input name="amount" required type="number" min="1" step="0.01" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Note for treasurer
              <textarea name="note" maxLength="300" required rows="2" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" placeholder="When you expect to visit the office" />
            </label>
            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
            <button disabled={formBusy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-60">
              {formBusy ? 'Submitting…' : 'Submit deposit notice'}
            </button>
          </form>
        </Modal>
      )}

      {/* Profile update */}
      {profileOpen && (
        <Modal title="Update member details" onClose={() => setProfileOpen(false)}>
          <p className="mb-4 text-sm text-slate-600">You can update contact and farm details. Financial balances require officer action.</p>
          <form className="space-y-4" onSubmit={handleProfile}>
            <label className="block text-xs font-bold text-slate-700">Phone<input name="phone" defaultValue={member.phone || ''} maxLength="30" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>
            <label className="block text-xs font-bold text-slate-700">Address / sitio<input name="address" defaultValue={member.address || ''} maxLength="250" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>
            <label className="block text-xs font-bold text-slate-700">Farm details<textarea name="farm_details" defaultValue={member.farm_details || ''} maxLength="500" rows="2" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>
            {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{formError}</p>}
            <button disabled={formBusy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-60">
              {formBusy ? 'Saving…' : 'Save contact details'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function EmptyState({ text }) {
  return <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">{text}</div>;
}
