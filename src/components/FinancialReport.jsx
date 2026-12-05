import { Download, Printer } from 'lucide-react';
import { downloadCsv } from '../lib/api.js';

const money = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function FinancialReport({ report }) {
  const members = report?.members || [];
  const summary = report?.summary || {};
  const rows = [
    ['Member ID', 'Full name', 'Classification', 'Share capital', 'Savings', 'Loan balance'],
    ...members.map((member) => [member.member_code, member.full_name, member.classification, member.share_capital, member.savings, member.loan_balance]),
  ];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-lg font-bold text-slate-900">Financial summary report</h2><p className="mt-1 text-xs text-slate-500">Member equity, savings and loan receivables for cooperative officer review.</p></div>
        <div className="no-print flex gap-2"><button onClick={() => downloadCsv('nprofaco-financial-summary.csv', rows)} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"><Download size={15} /> Export CSV</button><button onClick={() => window.print()} className="flex items-center gap-2 rounded-xl bg-coop-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-coop-950"><Printer size={15} /> Print report</button></div>
      </div>
      <div className="print-area space-y-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-col justify-between gap-4 border-b-2 border-coop-800 pb-5 sm:flex-row sm:items-center"><div><p className="text-[10px] font-bold uppercase tracking-widest text-coop-700">Republic of the Philippines • Oriental Mindoro</p><h3 className="mt-1 font-display text-lg font-extrabold text-slate-900 sm:text-xl">NAUJAN PROGRESSIVE FARMERS COOPERATIVE</h3><p className="text-xs text-slate-600">Barangay Barcenaga, Naujan • COOPTRACK Financial Statement</p></div><div className="text-xs text-slate-500 sm:text-right"><p className="font-bold text-slate-800">FINANCIAL SUMMARY</p><p>Generated: {new Date().toLocaleString('en-PH')}</p></div></div>
        <div className="grid gap-3 sm:grid-cols-3"><SummaryCard title="Total share capital" value={summary.shareCapital} hint="Paid-up member equity shares" /><SummaryCard title="Total member savings" value={summary.savings} hint="Verified savings ledger balance" /><SummaryCard title="Loan receivables" value={summary.loanBalance} hint={`Expected interest: ${money(summary.expectedInterest)}`} amber /></div>
        <div><h4 className="mb-3 font-display font-bold text-slate-900">Member equity, savings & receivables schedule</h4><div className="overflow-x-auto rounded-xl border border-slate-200"><table className="w-full min-w-[690px] text-left text-xs"><thead className="bg-slate-100 text-[10px] uppercase text-slate-600"><tr>{['Member ID', 'Full name', 'Classification', 'Share capital', 'Savings', 'Loan balance'].map((header) => <th key={header} className="px-3 py-3">{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{members.length ? members.map((member) => <tr key={member.id}><td className="px-3 py-3 font-mono">{member.member_code}</td><td className="px-3 py-3 font-semibold">{member.full_name}</td><td className="px-3 py-3">{member.classification}</td><td className="px-3 py-3 text-right">{money(member.share_capital)}</td><td className="px-3 py-3 text-right">{money(member.savings)}</td><td className="px-3 py-3 text-right">{money(member.loan_balance)}</td></tr>) : <tr><td className="px-3 py-7 text-center text-slate-500" colSpan="6">No member records are available for this report.</td></tr>}</tbody></table></div></div>
        <div className="grid gap-8 pt-5 text-center text-xs sm:grid-cols-3"><Signatory title="Treasurer" /><Signatory title="Secretary" /><Signatory title="Chairperson" /></div>
      </div>
    </section>
  );
}

function SummaryCard({ title, value, hint, amber }) {
  return <div className={`rounded-xl border p-4 ${amber ? 'border-amber-200 bg-amber-50' : 'border-coop-200 bg-coop-50'}`}><p className="text-[10px] font-bold uppercase tracking-wide text-coop-800">{title}</p><p className="mt-1 font-display text-xl font-extrabold text-slate-900">{money(value)}</p><p className="mt-1 text-[10px] text-slate-600">{hint}</p></div>;
}

function Signatory({ title }) {
  return <div className="pt-6"><div className="border-b border-slate-400 pb-2 font-bold text-slate-800">&nbsp;</div><p className="mt-2 text-slate-500">Cooperative {title}</p></div>;
}
