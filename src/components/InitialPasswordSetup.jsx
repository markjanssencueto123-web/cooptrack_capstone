import { useState } from 'react';
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api.js';

export default function InitialPasswordSetup({ supabase, session, onComplete, onSignOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Choose a password with at least 12 characters.');
      return;
    }
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const { error: passwordError } = await supabase.auth.updateUser({ password });
      if (passwordError) throw passwordError;
      const { data: sessionData } = await supabase.auth.getSession();
      const currentSession = sessionData.session || session;
      await apiRequest('/me/complete-password-setup', {
        method: 'POST',
        token: currentSession.access_token,
      });
      await onComplete(currentSession);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-coop-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-coop-100 bg-white p-6 shadow-soft sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="inline-flex rounded-xl bg-coop-100 p-2.5 text-coop-800"><KeyRound size={20} /></span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900">Set your password</h1>
          </div>
          <button onClick={onSignOut} className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"><LogOut size={14} /> Sign out</button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600">For your account’s security, replace the temporary password before using the member portal.</p>
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-coop-100 bg-coop-50 p-3 text-xs leading-5 text-coop-950"><ShieldCheck size={16} className="mt-0.5 shrink-0" />Use at least 12 characters and don’t reuse a password from another account.</p>
        <form className="mt-5 space-y-4" onSubmit={submit}>
          <label className="block text-xs font-bold text-slate-700">New password
            <input type="password" autoComplete="new-password" minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </label>
          <label className="block text-xs font-bold text-slate-700">Confirm new password
            <input type="password" autoComplete="new-password" minLength={12} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
          </label>
          {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white hover:bg-coop-950 disabled:opacity-50">{busy ? 'Updating password…' : 'Save new password'}</button>
        </form>
      </section>
    </main>
  );
}
