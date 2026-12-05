import { useMemo, useState } from 'react';
import {
  Archive, BadgeCheck, ClipboardList, Copy, KeyRound, Landmark, LogOut,
  Pencil, RefreshCw, RotateCcw, ShieldCheck, Trash2, Users, WalletCards,
} from 'lucide-react';
import FinancialReport from './FinancialReport.jsx';
import Modal from './Modal.jsx';

const money = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const timestamp = (v) => v ? new Date(v).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

const tabs = [
  { id: 'members',  label: 'Membership',    icon: Users },
  { id: 'archived', label: 'Archived',      icon: Archive },
  { id: 'deposits', label: 'Savings & Capital', icon: Landmark },
  { id: 'loans',    label: 'Loans',         icon: WalletCards },
  { id: 'audit',    label: 'Audit trail',   icon: ClipboardList },
  { id: 'reports',  label: 'Reports',       icon: BadgeCheck },
];

export default function AdminDashboard({ overview, onRefresh, onSignOut, onAction, busy, onBack }) {
  const [activeTab, setActiveTab]           = useState('members');
  const [filter, setFilter]                 = useState('');
  const [archiveFilter, setArchiveFilter]   = useState('');
  const [actionError, setActionError]       = useState('');
  const [actionSuccess, setActionSuccess]   = useState('');
  const [issuedCredentials, setIssuedCredentials] = useState(null);
  const [copied, setCopied]                 = useState(false);

  // Edit member modal state
  const [editMember, setEditMember]         = useState(null); // member object being edited
  const [editBusy, setEditBusy]             = useState(false);
  const [editError, setEditError]           = useState('');

  // Archived members state
  const [archivedMembers, setArchivedMembers] = useState([]);
  const [archivedLoaded, setArchivedLoaded]   = useState(false);
  const [archivedLoading, setArchivedLoading] = useState(false);

  const members      = overview.members || [];
  const applications = overview.applications || [];
  const loans        = overview.loans || [];
  const notices      = overview.depositNotices || [];
  const transactions = overview.transactions || [];
  const report       = overview.report || { summary: overview.summary, members };

  const isAdmin = overview.profile?.role === 'admin';

  const filteredMembers = useMemo(() =>
    members.filter((m) =>
      `${m.full_name} ${m.member_code} ${m.classification}`.toLowerCase().includes(filter.toLowerCase())
    ), [members, filter]);

  const filteredArchived = useMemo(() =>
    archivedMembers.filter((m) =>
      `${m.full_name} ${m.member_code} ${m.email}`.toLowerCase().includes(archiveFilter.toLowerCase())
    ), [archivedMembers, archiveFilter]);

  // ── Generic action wrapper ────────────────────────────────────────────
  async function perform(action, message) {
    setActionError(''); setActionSuccess('');
    try { await action(); setActionSuccess(message); await onRefresh(); }
    catch (err) { setActionError(err.message); }
  }

  async function refresh() {
    setActionError('');
    try { await onRefresh(); } catch (err) { setActionError(err.message); }
  }

  // ── Load archived members ─────────────────────────────────────────────
  async function loadArchived() {
    setArchivedLoading(true); setActionError('');
    try {
      const data = await onAction({ method: 'GET', path: '/officer/members/archived' });
      setArchivedMembers(data.members || []);
      setArchivedLoaded(true);
    } catch (err) { setActionError(err.message); }
    setArchivedLoading(false);
  }

  async function switchToArchived() {
    setActiveTab('archived');
    if (!archivedLoaded) await loadArchived();
  }

  // ── Archive / restore ─────────────────────────────────────────────────
  async function archiveMember(member) {
    if (!window.confirm(`Archive ${member.full_name}? Their account will be deactivated and hidden from the active register.`)) return;
    await perform(
      () => onAction({ method: 'POST', path: `/officer/members/${member.id}/archive` }),
      `${member.full_name} has been archived.`,
    );
    // Refresh archived list too if loaded
    if (archivedLoaded) await loadArchived();
  }

  async function restoreMember(member) {
    if (!window.confirm(`Restore ${member.full_name}? They will be moved back to the active member register.`)) return;
    setActionError(''); setActionSuccess('');
    try {
      await onAction({ method: 'POST', path: `/officer/members/${member.id}/restore` });
      setActionSuccess(`${member.full_name} has been restored.`);
      await onRefresh();
      await loadArchived();
    } catch (err) { setActionError(err.message); }
  }

  // ── Edit member info ──────────────────────────────────────────────────
  async function handleEditSubmit(e) {
    e.preventDefault();
    setEditBusy(true); setEditError('');
    const fd = new FormData(e.currentTarget);
    try {
      await onAction({
        method: 'PATCH',
        path: `/officer/members/${editMember.id}/info`,
        body: {
          full_name:    fd.get('full_name').trim(),
          email:        fd.get('email').trim(),
          phone:        fd.get('phone').trim(),
          address:      fd.get('address').trim(),
          farm_details: fd.get('farm_details').trim(),
          classification: fd.get('classification'),
        },
      });
      setEditMember(null);
      await onRefresh();
      setActionSuccess('Member information updated.');
    } catch (err) { setEditError(err.message); }
    setEditBusy(false);
  }

  // ── Deposit / loan / credentials helpers (unchanged) ─────────────────
  async function verifyDeposit(notice) {
    const ref = window.prompt('Enter the official receipt or cash verification reference:');
    if (!ref?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/deposits/${notice.id}/verify`, body: { reference: ref.trim() } }), 'Deposit verified and posted.');
  }

  async function recordPayment(loan) {
    const amount = window.prompt(`Amount received (remaining: ${money(Number(loan.total_payable) - Number(loan.amount_paid || 0))}):`);
    if (amount === null || !amount.trim()) return;
    const ref = window.prompt('Enter receipt or verification reference:');
    if (!ref?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/payments`, body: { amount: Number(amount), reference: ref.trim() } }), 'Repayment recorded.');
  }

  async function reviewLoan(loan, approve) {
    const reason = window.prompt(approve ? 'Optional approval note:' : 'Reason for rejection:');
    if (reason === null) return;
    if (!approve && !reason?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/loans/${loan.id}/review`, body: { approved: approve, reason: reason?.trim() || null } }), approve ? 'Loan approved.' : 'Loan rejected.');
  }

  async function verifyMembershipFee(member) {
    const amount = window.prompt(`Membership fee for ${member.full_name} (₱):`, '500');
    if (!amount?.trim()) return;
    const ref = window.prompt('Enter receipt or verification reference:');
    if (!ref?.trim()) return;
    await perform(() => onAction({ method: 'POST', path: `/officer/members/${member.id}/membership-fee`, body: { amount: Number(amount), reference: ref.trim() } }), 'Membership fee verified.');
  }

  async function createMemberLogin(member) {
    if (!window.confirm(`Create a login for ${member.full_name}? A temporary password will be shown once.`)) return;
    setActionError(''); setActionSuccess('');
    try {
      const creds = await onAction({ method: 'POST', path: `/officer/members/${member.id}/credentials`, body: {} });
      setIssuedCredentials({ ...creds, fullName: member.full_name });
      setCopied(false);
      await onRefresh();
    } catch (err) { setActionError(err.message); }
  }

  async function resetMemberPassword(member) {
    if (!window.confirm(`Reset password for ${member.full_name}? Their current password will stop working.`)) return;
    setActionError(''); setActionSuccess('');
    try {
      const creds = await onAction({ method: 'POST', path: `/officer/members/${member.id}/credentials/reset`, body: {} });
      setIssuedCredentials({ ...creds, fullName: member.full_name, isReset: true });
      setCopied(false);
      await onRefresh();
    } catch (err) { setActionError(err.message); }
  }

  async function copyTemporaryPassword() {
    try { await navigator.clipboard.writeText(issuedCredentials.temporaryPassword); setCopied(true); }
    catch { setActionError('Clipboard access unavailable.'); }
  }

  // ── Member row actions cell ───────────────────────────────────────────
  function MemberActions({ member }) {
    return (
      <div className="flex flex-col gap-1.5">
        {/* Login management */}
        {member.auth_user_id ? (
          <>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-center text-[10px] font-bold text-emerald-800">Login enabled</span>
            {isAdmin && (
              <button onClick={() => resetMemberPassword(member)} disabled={busy} className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] font-bold text-amber-900 disabled:opacity-50">
                <RotateCcw size={11} /> Reset password
              </button>
            )}
          </>
        ) : member.membership_fee_paid && member.email && isAdmin ? (
          <button onClick={() => createMemberLogin(member)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg bg-coop-800 px-2 py-1.5 text-[11px] font-bold text-white disabled:opacity-50">
            <KeyRound size={11} /> Create login
          </button>
        ) : (
          <span className="text-slate-400 text-[11px]">{!member.membership_fee_paid ? 'Verify fee first' : !member.email ? 'Email required' : 'Admin only'}</span>
        )}
        {/* Edit + Archive */}
        {isAdmin && (
          <div className="flex gap-1 mt-0.5">
            <button onClick={() => { setEditError(''); setEditMember(member); }} disabled={busy} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-coop-50 disabled:opacity-50">
              <Pencil size={11} /> Edit
            </button>
            <button onClick={() => archiveMember(member)} disabled={busy} className="flex items-center gap-1 rounded-lg border border-red-100 bg-red-50 px-2 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-50">
              <Archive size={11} /> Archive
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* ── Header ── */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={onBack} aria-label="Return to homepage" className="rounded-xl p-2 text-slate-500 hover:bg-coop-50"><Landmark size={18} /></button>
            <div className="h-7 w-px bg-slate-200" />
            <img src="/cooptrack-logo.png" alt="NProFaCo Logo" className="h-10 w-10 rounded-xl object-contain" />
            <div>
              <p className="font-display font-extrabold text-slate-900">COOPTRACK <span className="rounded-full bg-coop-100 px-2 py-0.5 text-[10px] text-coop-800">Officer Console</span></p>
              <p className="text-[11px] text-slate-500">NProFaCo • Barcenaga, Naujan</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={refresh} disabled={busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw size={14} /> Refresh</button>
            <button onClick={onSignOut} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-red-50 hover:text-red-700"><LogOut size={14} /><span className="hidden sm:inline">Sign out</span></button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        {/* Welcome */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center">
          <div>
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-900">Board & executive governance</span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-slate-900">Cooperative management</h1>
            <p className="mt-1 text-xs text-slate-500">Membership, deposits, loan applications and reports • Authorized officers only.</p>
          </div>
          <div className="text-xs text-slate-500">Signed in as <span className="font-bold capitalize text-coop-800">{overview.profile?.role?.replace('_', ' ')}</span></div>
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
              <button
                key={id}
                onClick={() => id === 'archived' ? switchToArchived() : setActiveTab(id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${activeTab === id ? 'bg-coop-800 text-white' : 'text-slate-600 hover:bg-coop-50 hover:text-coop-800'}`}
              >
                <Icon size={15} />{label}
                {id === 'members' && applications.length > 0 && (
                  <span className="rounded-full bg-amber-100 px-1.5 text-[10px] text-amber-900">{applications.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* ── MEMBERS tab ── */}
        {activeTab === 'members' && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">Membership applications & records</h2>
                <p className="mt-1 text-xs text-slate-500">Approve applications, edit member info, and manage account access.</p>
              </div>
              <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search name or member ID" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:max-w-xs" />
            </div>

            {/* Pending applications */}
            {applications.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[780px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>{['Applicant', 'Contact / farm details', 'Applied', 'Status / action'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {applications.map((app) => (
                      <tr key={app.id}>
                        <td className="px-3 py-3"><p className="font-bold text-slate-800">{app.full_name}</p><p className="mt-1 text-[10px] text-slate-500">{app.email}</p></td>
                        <td className="px-3 py-3 text-slate-600">{app.phone || '—'}<p className="mt-1">{app.address} {app.farm_details ? `• ${app.farm_details}` : ''}</p></td>
                        <td className="px-3 py-3 text-slate-500">{timestamp(app.created_at)}</td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <select id={`class-${app.id}`} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">
                              <option value="regular">Regular Member</option>
                              <option value="contributing_farmer">Contributing Farmer Member</option>
                            </select>
                            <button disabled={busy} onClick={() => { const cls = document.getElementById(`class-${app.id}`).value; perform(() => onAction({ method: 'POST', path: `/officer/memberships/${app.id}/approve`, body: { classification: cls } }), 'Membership approved.'); }} className="rounded-lg bg-coop-800 px-2.5 py-1.5 font-bold text-white disabled:opacity-50">Approve</button>
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-900">Pending</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Active member register */}
            <h3 className="pt-2 font-display font-bold text-slate-900">Active member register</h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[1100px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>
                    {['Member ID & name', 'Classification', 'Fee', 'Email', 'Contact', 'Share capital', 'Savings', 'Actions'].map((h) => (
                      <th key={h} className="px-3 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-3"><span className="font-mono text-slate-500">{m.member_code}</span><p className="mt-1 font-bold text-slate-800">{m.full_name}</p></td>
                      <td className="px-3 py-3 capitalize">{m.classification === 'regular' ? 'Regular Member' : 'Contributing Farmer'}</td>
                      <td className="px-3 py-3">{m.membership_fee_paid ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">Verified</span> : <button onClick={() => verifyMembershipFee(m)} disabled={busy} className="rounded-lg border border-coop-200 bg-coop-50 px-2 py-1 font-bold text-coop-800 disabled:opacity-50 text-[11px]">Verify fee</button>}</td>
                      <td className="px-3 py-3">{m.email || <span className="text-slate-400">—</span>}</td>
                      <td className="px-3 py-3">{m.phone || '—'}<p className="mt-0.5 text-slate-400 text-[10px]">{m.address || ''}</p></td>
                      <td className="px-3 py-3 text-right font-semibold">{money(m.share_capital)}</td>
                      <td className="px-3 py-3 text-right font-semibold">{money(m.savings)}</td>
                      <td className="px-3 py-3"><MemberActions member={m} /></td>
                    </tr>
                  ))}
                  {filteredMembers.length === 0 && <tr><td colSpan="8" className="px-3 py-7 text-center text-slate-500">No member records found.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── ARCHIVED tab ── */}
        {activeTab === 'archived' && (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="flex items-center gap-2">
                  <Archive size={16} className="text-slate-500" />
                  <h2 className="font-display text-lg font-bold text-slate-900">Archived Members</h2>
                </div>
                <p className="mt-1 text-xs text-slate-500">Deactivated accounts. Archived members cannot log in and are excluded from active reports.</p>
              </div>
              <div className="flex items-center gap-2">
                <input value={archiveFilter} onChange={(e) => setArchiveFilter(e.target.value)} placeholder="Search archived members" className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:max-w-xs" />
                <button onClick={loadArchived} disabled={archivedLoading || busy} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
                  <RefreshCw size={13} className={archivedLoading ? 'animate-spin' : ''} /> Refresh
                </button>
              </div>
            </div>

            {!archivedLoaded ? (
              <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                {archivedLoading ? 'Loading archived members…' : 'Click Refresh to load archived members.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[900px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                    <tr>{['Member ID & name', 'Classification', 'Email', 'Phone', 'Address', 'Archived on', 'Actions'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredArchived.map((m) => (
                      <tr key={m.id} className="bg-slate-50/60">
                        <td className="px-3 py-3">
                          <span className="font-mono text-slate-400">{m.member_code}</span>
                          <p className="mt-1 font-bold text-slate-600">{m.full_name}</p>
                        </td>
                        <td className="px-3 py-3 capitalize text-slate-500">{m.classification?.replace('_', ' ')}</td>
                        <td className="px-3 py-3 text-slate-500">{m.email || '—'}</td>
                        <td className="px-3 py-3 text-slate-500">{m.phone || '—'}</td>
                        <td className="px-3 py-3 text-slate-500">{m.address || '—'}</td>
                        <td className="px-3 py-3 text-slate-400">{timestamp(m.archived_at)}</td>
                        <td className="px-3 py-3">
                          <div className="flex flex-col gap-1.5">
                            {isAdmin && (
                              <>
                                <button onClick={() => { setEditError(''); setEditMember(m); }} disabled={busy} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-coop-50 disabled:opacity-50">
                                  <Pencil size={11} /> Edit info
                                </button>
                                <button onClick={() => restoreMember(m)} disabled={busy} className="flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">
                                  <RotateCcw size={11} /> Restore
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredArchived.length === 0 && (
                      <tr><td colSpan="7" className="px-3 py-8 text-center text-slate-500">No archived members found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ── DEPOSITS tab ── */}
        {activeTab === 'deposits' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Pending member deposit notices</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Verify physical cash received at the cooperative office before posting any balance change.</p>
            <div className="space-y-3">
              {notices.length ? notices.map((notice) => (
                <div key={notice.id} className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-bold text-slate-800">{notice.member_name} • {notice.account_type === 'share_capital' ? 'Share Capital' : 'Regular Savings'}</p>
                    <p className="mt-1 text-xs text-slate-600">{money(notice.amount)} • {notice.note || 'No note'} • {timestamp(notice.created_at)}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase text-amber-800">Awaiting in-person verification</p>
                  </div>
                  <button onClick={() => verifyDeposit(notice)} disabled={busy} className="rounded-xl bg-coop-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-coop-950 disabled:opacity-50">Verify & post</button>
                </div>
              )) : <Empty text="No pending deposit notices." />}
            </div>
          </section>
        )}

        {/* ── LOANS tab ── */}
        {activeTab === 'loans' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Loan applications & repayments</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">2% monthly simple-interest. Record repayments only after receiving over-the-counter cash. <span className="font-bold text-coop-800">Primary loan approval authority is the Treasurer; Admin retains full access.</span></p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[980px] text-left text-xs">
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
                        {loan.status === 'pending' ? (
                          <div className="flex gap-1.5">
                            <button onClick={() => reviewLoan(loan, true)} className="rounded-lg bg-coop-800 px-2 py-1.5 font-bold text-white">Approve</button>
                            <button onClick={() => reviewLoan(loan, false)} className="rounded-lg border border-red-200 px-2 py-1.5 font-bold text-red-700">Reject</button>
                          </div>
                        ) : ['active_debt', 'partly_paid'].includes(loan.status) ? (
                          <button onClick={() => recordPayment(loan)} className="rounded-lg border border-coop-200 bg-coop-50 px-2.5 py-1.5 font-bold text-coop-800">Record payment</button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                  {loans.length === 0 && <tr><td colSpan="8" className="px-3 py-8 text-center text-slate-500">No loan records.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── AUDIT tab ── */}
        {activeTab === 'audit' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">Automated transaction audit trail</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Timestamped payment outcomes including failed attempts. Failed attempts do not post to member balances.</p>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[850px] text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                  <tr>{['Timestamp', 'Category / action', 'Member', 'Description', 'Amount', 'By'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((entry) => (
                    <tr key={entry.id}>
                      <td className="px-3 py-3 text-slate-600">{timestamp(entry.created_at)}</td>
                      <td className="px-3 py-3">
                        <span className="rounded-full bg-coop-50 px-2 py-1 font-bold text-coop-800">{entry.category}</span>
                        <p className="mt-1 text-[10px] text-slate-500">{entry.action}</p>
                        {entry.payment_status && (
                          <span className={`mt-1 inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${entry.payment_status === 'Successful' ? 'bg-emerald-100 text-emerald-800' : entry.payment_status === 'Failed' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                            {entry.payment_status}
                          </span>
                        )}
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

        {/* ── REPORTS tab ── */}
        {activeTab === 'reports' && <FinancialReport report={report} />}
      </main>

      {/* ══ EDIT MEMBER MODAL ═══════════════════════════════════════════════ */}
      {editMember && (
        <Modal title={`Edit — ${editMember.full_name}`} onClose={() => setEditMember(null)} wide>
          <p className="mb-4 text-sm text-slate-600">Update this member's personal details, classification and contact information. Changes are logged in the audit trail.</p>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={handleEditSubmit}>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Full name
              <input name="full_name" required defaultValue={editMember.full_name} maxLength="160" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Email address
              <input name="email" type="email" required defaultValue={editMember.email} maxLength="254" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Phone
              <input name="phone" defaultValue={editMember.phone || ''} maxLength="30" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Address
              <input name="address" defaultValue={editMember.address || ''} maxLength="250" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Farm details
              <textarea name="farm_details" defaultValue={editMember.farm_details || ''} maxLength="500" rows="2" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Classification
              <select name="classification" defaultValue={editMember.classification} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
                <option value="regular">Regular Member</option>
                <option value="contributing_farmer">Contributing Farmer Member</option>
              </select>
            </label>
            {editError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 sm:col-span-2">{editError}</p>}
            <div className="flex gap-3 sm:col-span-2">
              <button type="submit" disabled={editBusy} className="flex-1 rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-50 hover:bg-coop-950 transition">
                {editBusy ? 'Saving…' : 'Save changes'}
              </button>
              <button type="button" onClick={() => setEditMember(null)} className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50">
                Cancel
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ══ CREDENTIALS MODAL ═══════════════════════════════════════════════ */}
      {issuedCredentials && (
        <Modal title={issuedCredentials.isReset ? 'Temporary password reset' : 'Member login created'} onClose={() => setIssuedCredentials(null)}>
          <p className="text-sm leading-6 text-slate-600">
            {issuedCredentials.isReset ? 'The previous password has been replaced. Share privately with ' : 'Share these credentials privately with '}
            <strong>{issuedCredentials.fullName}</strong>. The temporary password is shown only once.
          </p>
          <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Email</p><p className="mt-1 break-all font-semibold text-slate-900">{issuedCredentials.email}</p></div>
            <div><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Temporary password</p><p className="mt-1 break-all font-mono font-bold text-coop-900">{issuedCredentials.temporaryPassword}</p></div>
          </div>
          <p className="mt-3 text-xs leading-5 text-amber-900">The member must set a new password at their next sign-in. Do not share in a public channel.</p>
          {issuedCredentials.warning && <p role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">{issuedCredentials.warning}</p>}
          <button onClick={copyTemporaryPassword} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-coop-800 py-3 text-sm font-bold text-white hover:bg-coop-950">
            <Copy size={15} />{copied ? 'Copied!' : 'Copy temporary password'}
          </button>
        </Modal>
      )}
    </div>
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

function Empty({ text }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">{text}</div>;
}
