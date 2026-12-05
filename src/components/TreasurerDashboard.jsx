import { useMemo, useState } from 'react';
import {
  BadgeCheck, Banknote, ClipboardList, HandCoins, Landmark, LogOut,
  PiggyBank, RefreshCw, Users, WalletCards,
} from 'lucide-react';
import Modal from './Modal.jsx';

const money = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const ts = (v) => v ? new Date(v).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

// ── Interest rate config (easy to update) ──────────────────────────────────
// Annual rate applied to savings balance. 4% per annum = 0.04.
const SAVINGS_ANNUAL_RATE = 0.04;

function calcInterest(savingsEntries) {
  return savingsEntries.reduce((total, entry) => {
    const days = Math.max(0, (Date.now() - new Date(entry.created_at).getTime()) / 86_400_000);
    return total + Number(entry.amount) * SAVINGS_ANNUAL_RATE * days / 365;
  }, 0);
}

const tabs = [
  { id: 'loans',      label: 'Loan Approval',     icon: WalletCards },
  { id: 'savings',    label: 'Savings Input',      icon: PiggyBank },
  { id: 'honorarium', label: 'BOD Honorarium',     icon: Banknote },
  { id: 'audit',      label: 'Audit Trail',        icon: ClipboardList },
];

export default function TreasurerDashboard({ overview, onRefresh, onSignOut, onAction, busy, onBack }) {
  const [activeTab, setActiveTab] = useState('loans');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [savingsModal, setSavingsModal] = useState(null); // member object
  const [honorariumModal, setHonorariumModal] = useState(false);

  const members = overview.members || [];
  const loans = overview.loans || [];
  const notices = overview.depositNotices || [];
  const transactions = overview.transactions || [];

  const pendingLoans = useMemo(() => loans.filter((l) => l.status === 'pending'), [loans]);

  async function perform(action, message) {
    setActionError('');
    setActionSuccess('');
    try {
      await action();
      setActionSuccess(message);
      await onRefresh();
    } catch (err) {
      setActionError(err.message);
    }
  }

  async function reviewLoan(loan, approve) {
    const reason = window.prompt(approve ? 'Optional approval note:' : 'Reason for rejection (required):');
    if (reason === null) return;
    if (!approve && !reason?.trim()) return;
    await perform(
      () => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/review`, body: { approved: approve, reason: reason?.trim() || null } }),
      approve ? 'Loan approved.' : 'Loan rejected.',
    );
  }

  async function recordPayment(loan) {
    const remaining = Number(loan.total_payable) - Number(loan.amount_paid || 0);
    const amount = window.prompt(`Amount received (remaining: ${money(remaining)}):`);
    if (!amount?.trim()) return;
    const reference = window.prompt('Receipt / verification reference:');
    if (!reference?.trim()) return;
    await perform(
      () => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/payments`, body: { amount: Number(amount), reference: reference.trim() } }),
      'Repayment recorded.',
    );
  }

  async function verifyDeposit(notice) {
    const reference = window.prompt('Enter official receipt or cash verification reference:');
    if (!reference?.trim()) return;
    await perform(
      () => onAction({ method: 'POST', path: `/officer/deposits/${notice.id}/verify`, body: { reference: reference.trim() } }),
      'Deposit posted to member ledger.',
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={onBack} aria-label="Return to homepage" className="rounded-xl p-2 text-slate-500 hover:bg-coop-50">
              <Landmark size={18} />
            </button>
            <div className="h-7 w-px bg-slate-200" />
            <img src="/cooptrack-logo.png" alt="NProFaCo Logo" className="h-10 w-10 rounded-xl object-contain" />
            <div>
              <p className="font-display font-extrabold text-slate-900">
                COOPTRACK <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] text-blue-800">Treasurer Console</span>
              </p>
              <p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={async () => { setActionError(''); try { await onRefresh(); } catch (e) { setActionError(e.message); } }} disabled={busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw size={14} /> Refresh
            </button>
            <button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-700">
              <LogOut size={14} /><span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {/* Welcome */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-blue-900">Treasurer</span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">Treasurer Dashboard</h1>
            <p className="mt-1 text-xs text-slate-500">Loan approvals, savings recording, BOD honorarium & expenses.</p>
          </div>
          <div className="text-xs text-slate-500">
            Signed in as <span className="font-bold capitalize text-coop-800">{overview.profile?.role}</span>
          </div>
        </section>

        {/* KPIs */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi title="Active members" value={overview.summary?.memberCount ?? 0} icon={Users} />
          <Kpi title="Share capital" value={money(overview.summary?.shareCapital)} icon={Landmark} />
          <Kpi title="Member savings" value={money(overview.summary?.savings)} icon={WalletCards} />
          <Kpi title="Loan receivables" value={money(overview.summary?.loanBalance)} icon={BadgeCheck} />
        </section>

        {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</p>}
        {actionSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{actionSuccess}</p>}

        {/* Tab nav */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <div className="flex min-w-max gap-1">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setActiveTab(id)} className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${activeTab === id ? 'bg-coop-800 text-white' : 'text-slate-600 hover:bg-coop-50 hover:text-coop-800'}`}>
                <Icon size={15} />{label}
                {id === 'loans' && pendingLoans.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[10px] text-amber-900">{pendingLoans.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── Loan Approval tab ── */}
        {activeTab === 'loans' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Loan Applications & Repayments</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">2% monthly simple-interest. Record repayments only after receiving over-the-counter cash.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[900px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Borrower', 'Purpose / term', 'Principal', 'Interest', 'Payable', 'Balance', 'Status', 'Action'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loans.map((loan) => (
                    <tr key={loan.id}>
                      <td className="px-3 py-3 font-bold">{loan.member_name}<p className="mt-1 font-mono text-[10px] text-slate-500">{loan.id.slice(0, 8)}</p></td>
                      <td className="px-3 py-3">{loan.purpose}<p className="mt-1 text-slate-500">{loan.term_days} days</p></td>
                      <td className="px-3 py-3 text-right">{money(loan.principal)}</td>
                      <td className="px-3 py-3 text-right">{money(loan.interest)}</td>
                      <td className="px-3 py-3 text-right">{money(loan.total_payable)}</td>
                      <td className="px-3 py-3 text-right font-bold">{money(Number(loan.total_payable) - Number(loan.amount_paid || 0))}</td>
                      <td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 font-bold">{loan.status.replace('_', ' ')}</span></td>
                      <td className="px-3 py-3">
                        {loan.status === 'pending' && (
                          <div className="flex gap-1.5">
                            <button onClick={() => reviewLoan(loan, true)} disabled={busy} className="rounded-lg bg-coop-800 px-2.5 py-1.5 font-bold text-white disabled:opacity-50">Approve</button>
                            <button onClick={() => reviewLoan(loan, false)} disabled={busy} className="rounded-lg border border-red-200 px-2.5 py-1.5 font-bold text-red-700 disabled:opacity-50">Reject</button>
                          </div>
                        )}
                        {['active_debt', 'partly_paid'].includes(loan.status) && (
                          <button onClick={() => recordPayment(loan)} disabled={busy} className="rounded-lg border border-coop-200 bg-coop-50 px-2.5 py-1.5 font-bold text-coop-800 disabled:opacity-50">Record payment</button>
                        )}
                        {!['pending', 'active_debt', 'partly_paid'].includes(loan.status) && '—'}
                      </td>
                    </tr>
                  ))}
                  {loans.length === 0 && <tr><td colSpan="8" className="px-3 py-8 text-center text-slate-500">No loan records.</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Deposit notices that Treasurer can also verify */}
            {notices.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-3 font-display font-bold text-slate-900">Pending Deposit Notices</h3>
                <div className="space-y-3">
                  {notices.map((notice) => (
                    <div key={notice.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="font-bold text-slate-800">{notice.member_name} • {notice.account_type === 'share_capital' ? 'Share Capital' : 'Regular Savings'}</p>
                        <p className="mt-1 text-xs text-slate-600">{money(notice.amount)} • {notice.note || 'No note'} • {ts(notice.created_at)}</p>
                      </div>
                      <button onClick={() => verifyDeposit(notice)} disabled={busy} className="rounded-xl bg-coop-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-coop-950 disabled:opacity-50">Verify & post</button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ── Savings Input tab ── */}
        {activeTab === 'savings' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Member Savings — Direct Input</h2>
            <p className="mb-1 mt-1 text-xs text-slate-500">
              Record over-the-counter savings deposits directly for any member. Interest is computed at <strong>{(SAVINGS_ANNUAL_RATE * 100).toFixed(0)}% per annum</strong>, prorated daily from each deposit date.
            </p>
            {/* Interest rate note */}
            <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
              <strong>Interest formula:</strong> Amount × {(SAVINGS_ANNUAL_RATE * 100).toFixed(0)}% ÷ 365 × days since deposit. Computed per entry; cumulative interest shown per member.
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Member', 'Classification', 'Savings balance', 'Accrued interest', 'Action'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((member) => (
                    <tr key={member.id}>
                      <td className="px-3 py-3">
                        <p className="font-bold text-slate-800">{member.full_name}</p>
                        <p className="font-mono text-[10px] text-slate-500">{member.member_code}</p>
                      </td>
                      <td className="px-3 py-3 capitalize">{member.classification?.replace('_', ' ')}</td>
                      <td className="px-3 py-3 text-right font-semibold">{money(member.savings)}</td>
                      <td className="px-3 py-3 text-right text-emerald-700 font-semibold">
                        {money(calcInterest(
                          (overview.savingsEntries || []).filter((e) => e.member_id === member.id && e.account_type === 'savings')
                        ))}
                      </td>
                      <td className="px-3 py-3">
                        <button
                          onClick={() => setSavingsModal(member)}
                          disabled={busy}
                          className="rounded-lg bg-coop-800 px-3 py-1.5 font-bold text-white disabled:opacity-50"
                        >
                          Add savings
                        </button>
                      </td>
                    </tr>
                  ))}
                  {members.length === 0 && <tr><td colSpan="5" className="px-3 py-8 text-center text-slate-500">No members.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── BOD Honorarium tab ── */}
        {activeTab === 'honorarium' && (
          <HonorariumTab
            onAction={onAction}
            onRefresh={onRefresh}
            busy={busy}
            token={overview.token}
          />
        )}

        {/* ── Audit tab ── */}
        {activeTab === 'audit' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Transaction Audit Trail</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Timestamped records of all financial activity.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[800px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Timestamp', 'Category / action', 'Member', 'Description', 'Amount', 'By'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-3 py-3 text-slate-600">{ts(entry.created_at)}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-coop-50 px-2 py-1 font-bold text-coop-800">{entry.category}</span>
                        <p className="mt-1 text-[10px] text-slate-500">{entry.action}</p>
                      </td>
                      <td className="px-3 py-3 font-semibold">{entry.member_name || '—'}</td>
                      <td className="max-w-sm px-3 py-3 text-slate-600">{entry.description}</td>
                      <td className="px-3 py-3 text-right">{entry.amount ? money(entry.amount) : '—'}</td>
                      <td className="px-3 py-3">{entry.actor_name || 'System'}</td>
                    </tr>
                  ))}
                  {transactions.length === 0 && <tr><td colSpan="6" className="px-3 py-8 text-center text-slate-500">No transaction log entries.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Savings input modal */}
      {savingsModal && (
        <SavingsInputModal
          member={savingsModal}
          busy={busy}
          onClose={() => setSavingsModal(null)}
          onSubmit={async (body) => {
            await perform(
              () => onAction({ method: 'POST', path: '/officer/savings/direct', body }),
              'Savings recorded successfully.',
            );
            setSavingsModal(null);
          }}
        />
      )}
    </div>
  );
}

// ── Honorarium / Expenses tab ───────────────────────────────────────────────
function HonorariumTab({ onAction, onRefresh, busy }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ recipient: '', role: '', amount: '', type: 'honorarium', description: '', period: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  async function load() {
    setLoading(true);
    try {
      const data = await onAction({ method: 'GET', path: '/officer/honorarium' });
      setRecords(data.records || []);
      setLoaded(true);
    } catch (e) { setErr(e.message); }
    setLoading(false);
  }

  async function submit(e) {
    e.preventDefault();
    setErr(''); setOk('');
    try {
      await onAction({ method: 'POST', path: '/officer/honorarium', body: { ...form, amount: Number(form.amount) } });
      setOk('Record saved.');
      setShowForm(false);
      setForm({ recipient: '', role: '', amount: '', type: 'honorarium', description: '', period: '' });
      await load();
    } catch (e) { setErr(e.message); }
  }

  if (!loaded) return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">BOD Honorarium & Expenses</h2>
          <p className="mt-1 text-xs text-slate-500">Record pasahod sa BOD (honoraria) and cooperative operational expenses.</p>
        </div>
        <button onClick={load} disabled={loading} className="rounded-xl bg-coop-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">
          {loading ? 'Loading…' : 'Load records'}
        </button>
      </div>
      {err && <p className="mt-3 text-xs text-red-700">{err}</p>}
    </section>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">BOD Honorarium & Expenses</h2>
          <p className="mt-1 text-xs text-slate-500">Pasahod sa BOD (honoraria) and cooperative operational expenses.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading || busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw size={13} /> Refresh
          </button>
          <button onClick={() => setShowForm((v) => !v)} className="rounded-xl bg-coop-800 px-4 py-2 text-xs font-bold text-white hover:bg-coop-950">
            {showForm ? 'Cancel' : '+ Add record'}
          </button>
        </div>
      </div>

      {err && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{err}</p>}
      {ok && <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{ok}</p>}

      {showForm && (
        <form onSubmit={submit} className="mb-6 grid gap-3 rounded-2xl border border-coop-100 bg-coop-50 p-5 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">
            Recipient name
            <input required value={form.recipient} onChange={(e) => setForm((f) => ({ ...f, recipient: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Role / position
            <input value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" placeholder="e.g. Chairperson, Treasurer" />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Type
            <select value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
              <option value="honorarium">BOD Honorarium (Pasahod)</option>
              <option value="expense">Operational Expense</option>
              <option value="allowance">Meeting Allowance</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Amount (₱)
            <input required type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Period (e.g. December 2026)
            <input value={form.period} onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
            Description / remarks
            <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows="2" className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <button type="submit" disabled={busy} className="rounded-xl bg-coop-800 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">
            {busy ? 'Saving…' : 'Save record'}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[700px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
            <tr>{['Date', 'Recipient', 'Role', 'Type', 'Period', 'Amount', 'Description'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {records.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-3 text-slate-500">{ts(r.created_at)}</td>
                <td className="px-3 py-3 font-bold">{r.recipient}</td>
                <td className="px-3 py-3">{r.role || '—'}</td>
                <td className="px-3 py-3">
                  <span className={`rounded-full px-2 py-0.5 font-bold capitalize ${r.type === 'honorarium' ? 'bg-coop-100 text-coop-800' : r.type === 'expense' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
                    {r.type}
                  </span>
                </td>
                <td className="px-3 py-3">{r.period || '—'}</td>
                <td className="px-3 py-3 text-right font-semibold">{money(r.amount)}</td>
                <td className="px-3 py-3 text-slate-600">{r.description || '—'}</td>
              </tr>
            ))}
            {records.length === 0 && (
              <tr><td colSpan="7" className="px-3 py-8 text-center text-slate-500">No honorarium or expense records yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      {records.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-4">
          {['honorarium', 'expense', 'allowance', 'other'].map((type) => {
            const total = records.filter((r) => r.type === type).reduce((s, r) => s + Number(r.amount), 0);
            if (!total) return null;
            return <div key={type} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs"><p className="font-bold uppercase text-slate-500">{type}</p><p className="font-display text-lg font-extrabold text-slate-900">{money(total)}</p></div>;
          })}
          <div className="rounded-xl border border-coop-200 bg-coop-50 px-4 py-2 text-xs">
            <p className="font-bold uppercase text-coop-800">Grand total</p>
            <p className="font-display text-lg font-extrabold text-slate-900">{money(records.reduce((s, r) => s + Number(r.amount), 0))}</p>
          </div>
        </div>
      )}
    </section>
  );
}

// ── Savings input modal ─────────────────────────────────────────────────────
function SavingsInputModal({ member, busy, onClose, onSubmit }) {
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [err, setErr] = useState('');

  async function handle(e) {
    e.preventDefault();
    setErr('');
    if (!amount || Number(amount) <= 0) { setErr('Enter a valid amount.'); return; }
    if (!reference.trim()) { setErr('Reference is required.'); return; }
    try {
      await onSubmit({ memberId: member.id, amount: Number(amount), reference: reference.trim() });
    } catch (e) { setErr(e.message); }
  }

  return (
    <Modal title={`Add Savings — ${member.full_name}`} onClose={onClose}>
      <p className="mb-4 text-sm text-slate-600">Record an over-the-counter savings deposit for this member. The amount is posted immediately to their ledger.</p>
      <form onSubmit={handle} className="space-y-4">
        <label className="block text-xs font-bold text-slate-700">
          Amount (₱)
          <input type="number" min="1" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        </label>
        <label className="block text-xs font-bold text-slate-700">
          Official receipt / reference
          <input required value={reference} onChange={(e) => setReference(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        </label>
        {err && <p className="text-xs text-red-700">{err}</p>}
        <button type="submit" disabled={busy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-50">
          {busy ? 'Posting…' : 'Post savings deposit'}
        </button>
      </form>
    </Modal>
  );
}

function Kpi({ title, value, icon: Icon }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
        <span className="rounded-xl bg-coop-100 p-2 text-coop-800"><Icon size={17} /></span>
      </div>
      <p className="mt-3 font-display text-xl font-extrabold text-slate-900">{value}</p>
    </article>
  );
}
