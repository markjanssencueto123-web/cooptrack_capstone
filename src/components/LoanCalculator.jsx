import { useMemo, useState } from 'react';
import { Calculator, Send } from 'lucide-react';

const money = (value) => `₱${Number(value || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function LoanCalculator({ onSubmit, busy }) {
  const [principal, setPrincipal] = useState(10000);
  const [days, setDays] = useState(90);
  const [purpose, setPurpose] = useState('Palay Seeds & Fertilizer');
  const [submissionError, setSubmissionError] = useState('');
  const estimate = useMemo(() => {
    const interest = (Number(days) * Number(principal) * 0.02) / 30;
    return { interest, total: Number(principal) + interest };
  }, [principal, days]);

  async function submit(event) {
    event.preventDefault();
    setSubmissionError('');
    try {
      await onSubmit({ principal: Number(principal), termDays: Number(days), purpose });
    } catch (error) {
      setSubmissionError(error.message);
    }
  }

  return (
    <section id="loan-calculator" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="font-display text-lg font-bold text-slate-900">Loan application & calculator</h2><span className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800">2% / 30 days</span></div>
      <p className="mb-4 text-xs leading-5 text-slate-500">Interest = (Days × Principal × 2%) ÷ 30. Final terms are subject to cooperative officer review.</p>
      <form className="space-y-4" onSubmit={submit}>
        <label className="block text-xs font-bold text-slate-700">Loan principal (₱)
          <input required min="1000" max="100000" step="500" type="number" value={principal} onChange={(event) => setPrincipal(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-coop-600" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">Term
            <select value={days} onChange={(event) => setDays(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800">
              {[30, 60, 90, 120, 180].map((term) => <option key={term} value={term}>{term} days ({term / 30} {term === 30 ? 'month' : 'months'})</option>)}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-700">Agricultural purpose
            <select value={purpose} onChange={(event) => setPurpose(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800">
              {['Palay Seeds & Fertilizer', 'Calamansi Orchard Care', 'Farm Equipment Repair', 'Livestock Feed & Capital', 'Emergency Household'].map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        </div>
        <div className="space-y-2 rounded-xl border border-coop-200 bg-coop-50/80 p-4 text-xs">
          <div className="flex justify-between text-slate-600"><span>Principal</span><strong className="text-slate-900">{money(principal)}</strong></div>
          <div className="flex justify-between text-slate-600"><span>Estimated interest ({days} days)</span><strong className="text-amber-800">{money(estimate.interest)}</strong></div>
          <div className="flex items-center justify-between border-t border-coop-200 pt-2 font-bold text-coop-950"><span>Total payable if approved</span><span className="font-display text-lg">{money(estimate.total)}</span></div>
        </div>
        <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-900"><Calculator size={15} className="mt-0.5 shrink-0" />This is an estimate based on the stated formula. Applying does not release funds or create a loan until approved.</p>
        {submissionError && <p role="alert" className="text-xs text-red-700">{submissionError}</p>}
        <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-coop-800 py-3 text-sm font-bold text-white hover:bg-coop-950 disabled:cursor-not-allowed disabled:opacity-60"><Send size={15} />{busy ? 'Submitting…' : 'Submit application for review'}</button>
      </form>
    </section>
  );
}
