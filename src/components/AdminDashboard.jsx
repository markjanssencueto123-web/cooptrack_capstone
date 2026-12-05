import { useMemo, useState } from 'react';
import {
  BadgeCheck, ClipboardList, Copy, KeyRound, Landmark, LogOut, RefreshCw, RotateCcw,
  ShieldCheck, Users, WalletCards,
} from 'lucide-react';
import FinancialReport from './FinancialReport.jsx';
import Modal from './Modal.jsx';

const money = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const timestamp = (value) => value ? new Date(value).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
const tabs = [
  { id: 'members', label: 'Membership', icon: Users },
  { id: 'deposits', label: 'Savings & Capital', icon: Landmark },
  { id: 'loans', label: 'Loans', icon: WalletCards },
  { id: 'audit', label: 'Audit trail', icon: ClipboardList },
  { id: 'reports', label: 'Reports', icon: BadgeCheck },
];

export default function AdminDashboard({ overview, onRefresh, onSignOut, onAction, busy, onBack }) {
  const [activeTab, setActiveTab] = useState('members');
  const [filter, setFilter] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [issuedCredentials, setIssuedCredentials] = useState(null);
  const [copied, setCopied] = useState(false);
  const members = overview.members || [];
  const applications = overview.applications || [];
  const loans = overview.loans || [];
  const notices = overview.depositNotices || [];
  const transactions = overview.transactions || [];
  const report = overview.report || { summary: overview.summary, members };
  const filteredMembers = useMemo(() => members.filter((member) => `${member.full_name} ${member.member_code} ${member.classification}`.toLowerCase().includes(filter.toLowerCase())), [members, filter]);

  async function perform(action, message) {
    setActionError('');
    setActionSuccess('');
    try {
      await action();
      setActionSuccess(message);
      await onRefresh();
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function refresh() {
    setActionError('');
    try {
      await onRefresh();
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function verifyDeposit(notice) {
    const reference = window.prompt('Enter the official receipt or cash verification reference:');
    if (!reference?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/deposits/${notice.id}/verify`, body: { reference: reference.trim() } }), 'Deposit notice verified and posted to the ledger.');
  }

  async function recordPayment(loan) {
    const amount = window.prompt(`Amount received in person (remaining balance ${money(Number(loan.total_payable) - Number(loan.amount_paid || 0))}):`);
    if (amount === null || !amount.trim()) return;
    const reference = window.prompt('Enter official receipt or verification reference:');
    if (!reference?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/payments`, body: { amount: Number(amount), reference: reference.trim() } }), 'Repayment recorded and loan balance updated.');
  }

  async function reviewLoan(loan, approve) {
    const reason = window.prompt(approve ? 'Optional approval note:' : 'Reason for rejection:');
    if (reason === null) return;
    if (!approve && !reason?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/review`, body: { approved: approve, reason: reason?.trim() || null } }), approve ? 'Loan approved and activated.' : 'Loan application rejected.');
  }

  async function verifyMembershipFee(member) {
    const amount = window.prompt(`Membership fee received in person for ${member.full_name} (₱):`, '500');
    if (amount === null || !amount.trim()) return;
    const reference = window.prompt('Enter official receipt or verification reference:');
    if (!reference?.trim()) return;
    await perform(() => onAction({
      method: 'POST',
      path: `/officer/members/${member.id}/membership-fee`,
      body: { amount: Number(amount), reference: reference.trim() },
    }), 'Membership fee verified and audit logged.');
  }

  async function createMemberLogin(member) {
    if (!window.confirm(`Create a login for ${member.full_name}? A temporary password will be shown once.`)) return;
    setActionError('');
    setActionSuccess('');
    try {
      const credentials = await onAction({
        method: 'POST',
        path: `/officer/members/${member.id}/credentials`,
        body: {},
      });
      setIssuedCredentials({ ...credentials, fullName: member.full_name });
      setCopied(false);
      try {
        await onRefresh();
      } catch (error) {
        setActionError(`Login was created, but the member list could not refresh: ${error.message}`);
      }
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function resetMemberPassword(member) {
    if (!window.confirm(`Reset the login password for ${member.full_name}? Their current password will stop working, and they must choose a new password at next sign-in. The new temporary password will be shown once.`)) return;
    setActionError('');
    setActionSuccess('');
    try {
      const credentials = await onAction({
        method: 'POST',
        path: `/officer/members/${member.id}/credentials/reset`,
        body: {},
      });
      setIssuedCredentials({ ...credentials, fullName: member.full_name, isReset: true });
      setCopied(false);
      try {
        await onRefresh();
      } catch (error) {
        setActionError(`Password was reset, but the member list could not refresh: ${error.message}`);
      }
    } catch (error) {
      setActionError(error.message);
    }
  }

  async function copyTemporaryPassword() {
    try {
      await navigator.clipboard.writeText(issuedCredentials.temporaryPassword);
      setCopied(true);
    } catch {
      setActionError('Clipboard access is unavailable. Copy only the temporary password value from this dialog.');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3"><button onClick={onBack} aria-label="Return to homepage" className="rounded-xl p-2 text-slate-500 hover:bg-coop-50"><Landmark size={18} /></button><div className="h-7 w-px bg-slate-200" /><img
    src="/cooptrack-logo.png"
    alt="NProFaCo Logo"
    className="h-10 w-10 rounded-xl object-contain"
/><div><p className="font-display font-extrabold text-slate-900">COOPTRACK <span className="rounded-full bg-coop-100 px-2 py-0.5 text-[10px] text-coop-800">Officer Console</span></p><p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p></div></div>
          <div className="flex items-center gap-2"><button onClick={refresh} disabled={busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} /> Refresh</button><button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-700"><LogOut size={14} /><span className="hidden sm:inline">Sign out</span></button></div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"><div><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-900">Board & executive governance</span><h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">Cooperative management</h1><p className="mt-1 text-xs text-slate-500">Membership, deposits, loan applications and reports • Authorized officers only.</p></div><div className="text-xs text-slate-500">Signed in as <span className="font-bold capitalize text-coop-800">{overview.profile?.role?.replace('_', ' ')}</span></div></section>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Kpi title="Active members" value={overview.summary?.memberCount ?? 0} icon={Users} /><Kpi title="Share capital" value={money(overview.summary?.shareCapital)} icon={Landmark} /><Kpi title="Member savings" value={money(overview.summary?.savings)} icon={WalletCards} /><Kpi title="Loan receivables" value={money(overview.summary?.loanBalance)} icon={BadgeCheck} /></section>
        {actionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{actionError}</p>}
        {actionSuccess && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{actionSuccess}</p>}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"><div className="flex min-w-max gap-1">{tabs.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setActiveTab(id)} className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${activeTab === id ? 'bg-coop-800 text-white' : 'text-slate-600 hover:bg-coop-50 hover:text-coop-800'}`}><Icon size={15} />{label}{id === 'members' && applications.length > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-[10px] text-amber-900">{applications.length}</span>}</button>)}</div></div>
        {activeTab === 'members' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-display text-lg font-bold text-slate-900">Membership applications & records</h2><p className="mt-1 text-xs text-slate-500">Approve applications and classify members after verifying required documents and fees.</p></div><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search name or member ID" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:max-w-xs" /></div>
          <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[780px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{['Applicant', 'Contact / farm details', 'Applied', 'Status / action'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{applications.map((application) => <tr key={application.id}><td className="px-3 py-3"><p className="font-bold text-slate-800">{application.full_name}</p><p className="mt-1 text-[10px] text-slate-500">{application.email}</p></td><td className="px-3 py-3 text-slate-600">{application.phone || '—'}<p className="mt-1">{application.address || ''} {application.farm_details ? `• ${application.farm_details}` : ''}</p></td><td className="px-3 py-3 text-slate-500">{timestamp(application.created_at)}</td><td className="px-3 py-3"><div className="flex flex-wrap items-center gap-2"><select id={`class-${application.id}`} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"><option value="regular">Regular Member</option><option value="contributing_farmer">Contributing Farmer Member</option></select><button disabled={busy} onClick={() => { const classification = document.getElementById(`class-${application.id}`).value; perform(() => onAction({ method: 'POST', path: `/officer/memberships/${application.id}/approve`, body: { classification } }), 'Membership application approved.'); }} className="rounded-lg bg-coop-800 px-2.5 py-1.5 font-bold text-white disabled:opacity-50">Approve</button><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">Pending</span></div></td></tr>)}
            {applications.length === 0 && <tr><td className="px-3 py-8 text-center text-slate-500" colSpan="4">No membership applications are awaiting review.</td></tr>}</tbody></table></div>
          <h3 className="pt-2 font-display font-bold text-slate-900">Current member register</h3><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[1200px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{['Member ID & name', 'Classification', 'Membership fee', 'Login email', 'Contact', 'Share capital', 'Savings', 'Account access'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}<th className="px-3 py-3">Fee action</th></tr></thead><tbody className="divide-y divide-slate-100">{filteredMembers.map((member) => <tr key={member.id}><td className="px-3 py-3"><span className="font-mono text-slate-500">{member.member_code}</span><p className="mt-1 font-bold text-slate-800">{member.full_name}</p></td><td className="px-3 py-3">{member.classification === 'regular' ? 'Regular Member' : 'Contributing Farmer Member'}</td><td className="px-3 py-3">{member.membership_fee_paid ? <span className="rounded-full bg-emerald-100 px-2 py-1 font-bold text-emerald-800">Verified</span> : <span className="rounded-full bg-amber-100 px-2 py-1 font-bold text-amber-900">Pending</span>}</td><td className="px-3 py-3">{member.email || 'Email required'}</td><td className="px-3 py-3">{member.phone || '—'}<p className="mt-1 text-slate-500">{member.address || ''}</p></td><td className="px-3 py-3 text-right font-semibold">{money(member.share_capital)}</td><td className="px-3 py-3 text-right font-semibold">{money(member.savings)}</td><td className="px-3 py-3">{member.auth_user_id ? <div className="space-y-2"><span className="block rounded-full bg-emerald-100 px-2 py-1 text-center font-bold text-emerald-800">Login enabled</span>{overview.profile?.role === 'admin' && <button onClick={() => resetMemberPassword(member)} disabled={busy} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-bold text-amber-900 disabled:opacity-50"><RotateCcw size={13} /> Reset temp password</button>}</div> : member.membership_fee_paid && member.email && overview.profile?.role === 'admin' ? <button onClick={() => createMemberLogin(member)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-coop-800 px-2.5 py-1.5 font-bold text-white disabled:opacity-50"><KeyRound size={13} /> Create login</button> : <span className="text-slate-500">{!member.membership_fee_paid ? 'Verify fee first' : !member.email ? 'Email required' : 'Admin only'}</span>}</td><td className="px-3 py-3">{member.membership_fee_paid ? '—' : <button onClick={() => verifyMembershipFee(member)} disabled={busy} className="rounded-lg border border-coop-200 bg-coop-50 px-2.5 py-1.5 font-bold text-coop-800 disabled:opacity-50">Verify cash fee</button>}</td></tr>)}{filteredMembers.length === 0 && <tr><td className="px-3 py-7 text-center text-slate-500" colSpan="9">No member records found.</td></tr>}</tbody></table></div>
        </section>}
        {activeTab === 'deposits' && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-display text-lg font-bold text-slate-900">Pending member deposit notices</h2><p className="mb-4 mt-1 text-xs text-slate-500">Verify physical cash received at the cooperative office before posting any balance change.</p><div className="space-y-3">{notices.length ? notices.map((notice) => <div key={notice.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center"><div><p className="font-bold text-slate-800">{notice.member_name} • {notice.account_type === 'share_capital' ? 'Share Capital' : 'Regular Savings'}</p><p className="mt-1 text-xs text-slate-600">{money(notice.amount)} • {notice.note || 'No note'} • {timestamp(notice.created_at)}</p><p className="mt-1 text-[10px] font-bold uppercase text-amber-800">Awaiting in-person verification</p></div><button onClick={() => verifyDeposit(notice)} disabled={busy} className="rounded-xl bg-coop-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-coop-950 disabled:opacity-50">Verify & post</button></div>) : <Empty text="No pending deposit notices." />}</div></section>}
        {activeTab === 'loans' && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-display text-lg font-bold text-slate-900">Loan applications & repayments</h2><p className="mb-4 mt-1 text-xs text-slate-500">2% monthly simple-interest formula. Record repayments only after receiving an over-the-counter payment. <span className="font-bold text-coop-800">Primary loan approval authority is the Treasurer; Admin retains full access.</span></p><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[980px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{['Borrower / application', 'Purpose / term', 'Principal', 'Interest', 'Payable', 'Balance', 'Status', 'Officer action'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{loans.map((loan) => <tr key={loan.id}><td className="px-3 py-3 font-bold">{loan.member_name}<p className="mt-1 font-mono text-[10px] text-slate-500">{loan.id.slice(0, 8)}</p></td><td className="px-3 py-3">{loan.purpose}<p className="mt-1 text-slate-500">{loan.term_days} days</p></td><td className="px-3 py-3 text-right">{money(loan.principal)}</td><td className="px-3 py-3 text-right">{money(loan.interest)}</td><td className="px-3 py-3 text-right">{money(loan.total_payable)}</td><td className="px-3 py-3 text-right font-bold">{money(Number(loan.total_payable) - Number(loan.amount_paid || 0))}</td><td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 font-bold">{loan.status.replace('_', ' ')}</span></td><td className="px-3 py-3">{loan.status === 'pending' ? <div className="flex gap-1.5"><button onClick={() => reviewLoan(loan, true)} className="rounded-lg bg-coop-800 px-2 py-1.5 font-bold text-white">Approve</button><button onClick={() => reviewLoan(loan, false)} className="rounded-lg border border-red-200 px-2 py-1.5 font-bold text-red-700">Reject</button></div> : ['active_debt', 'partly_paid'].includes(loan.status) ? <button onClick={() => recordPayment(loan)} className="rounded-lg border border-coop-200 bg-coop-50 px-2.5 py-1.5 font-bold text-coop-800">Record payment</button> : '—'}</td></tr>)}{loans.length === 0 && <tr><td className="px-3 py-8 text-center text-slate-500" colSpan="8">No loan applications or loans are recorded.</td></tr>}</tbody></table></div></section>}
        {activeTab === 'audit' && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><h2 className="font-display text-lg font-bold text-slate-900">Automated transaction audit trail</h2><p className="mb-4 mt-1 text-xs text-slate-500">Timestamped payment outcomes include failed attempts; failed attempts do not post to member balances.</p><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr>{['Date & exact timestamp', 'Category / action', 'Member', 'Description', 'Amount', 'Performed by'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{transactions.map((entry) => <tr key={entry.id}><td className="px-3 py-3 text-slate-600">{timestamp(entry.created_at)}</td><td className="px-3 py-3"><span className="rounded-full bg-coop-50 px-2 py-1 font-bold text-coop-800">{entry.category}</span><p className="mt-1 text-[10px] text-slate-500">{entry.action}</p>{entry.payment_status && <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.payment_status === 'Successful' ? 'bg-emerald-100 text-emerald-800' : entry.payment_status === 'Failed' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>{entry.payment_status}</span>}</td><td className="px-3 py-3 font-semibold">{entry.member_name || '—'}</td><td className="max-w-sm px-3 py-3 text-slate-600">{entry.description}</td><td className="px-3 py-3 text-right">{entry.amount ? money(entry.amount) : '—'}</td><td className="px-3 py-3">{entry.actor_name || 'System'}</td></tr>)}{transactions.length === 0 && <tr><td colSpan="6" className="px-3 py-8 text-center text-slate-500">No transaction log entries.</td></tr>}</tbody></table></div></section>}
        {activeTab === 'reports' && <FinancialReport report={report} />}
      </main>
      {issuedCredentials && <Modal title={issuedCredentials.isReset ? 'Temporary password reset' : 'Member login created'} onClose={() => setIssuedCredentials(null)}>
        <p className="text-sm leading-6 text-slate-600">{issuedCredentials.isReset ? 'The previous password has been replaced. Share this new temporary password privately with ' : 'Share these credentials privately with '}<strong>{issuedCredentials.fullName}</strong>. The temporary password is shown only once and is not saved in the COOPTRACK database.</p>
        <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Username / email</p><p className="mt-1 break-all font-semibold text-slate-900">{issuedCredentials.email}</p></div>
          <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Temporary password</p><p className="mt-1 break-all font-mono font-bold text-coop-900">{issuedCredentials.temporaryPassword}</p></div>
        </div>
        <p className="mt-3 text-xs leading-5 text-amber-900">Use only the password value shown above in the login form. The member must set a new password at their next sign-in. Do not send credentials in a public channel.</p>
        {issuedCredentials.warning && <p role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-5 text-amber-950">{issuedCredentials.warning}</p>}
        <button onClick={copyTemporaryPassword} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-coop-800 py-3 text-sm font-bold text-white hover:bg-coop-950"><Copy size={15} />{copied ? 'Copied temporary password' : 'Copy temporary password'}</button>
      </Modal>}
    </div>
  );
}

function Kpi({ title, value, icon: Icon }) {
  return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{title}</span><span className="rounded-xl bg-coop-100 p-2 text-coop-800"><Icon size={17} /></span></div><p className="mt-3 font-display text-xl font-extrabold text-slate-900">{value}</p></article>;
}

function Empty({ children }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">{children}</div>;
}
