import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, LoaderCircle, Mail, ShieldCheck, Users } from 'lucide-react';
import LandingPage from './components/LandingPage.jsx';
import MemberPortal from './components/MemberPortal.jsx';
import AdminDashboard from './components/AdminDashboard.jsx';
import TreasurerDashboard from './components/TreasurerDashboard.jsx';
import SecretaryDashboard from './components/SecretaryDashboard.jsx';
import InitialPasswordSetup from './components/InitialPasswordSetup.jsx';
import Modal from './components/Modal.jsx';
import { apiRequest } from './lib/api.js';
import { supabase, supabaseConfigured } from './lib/supabase.js';

const OFFICER_ROLES = new Set(['treasurer', 'secretary', 'chairperson', 'admin']);

function getOfficerView(role) {
  if (role === 'treasurer') return 'treasurer';
  if (role === 'secretary') return 'secretary';
  return 'officer'; // admin, chairperson
}

export default function App() {
  const [session, setSession] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [view, setView] = useState('landing');
  const [modal, setModal] = useState(null); // 'login' | 'officer-login' | 'apply-verify' | 'apply-otp' | 'apply'
  const [verifyEmail, setVerifyEmail] = useState(''); // email being verified
  const [otpSent, setOtpSent]   = useState(false);
  const [otpBusy, setOtpBusy]   = useState(false);
  const [otpError, setOtpError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [configNoticeDismissed, setConfigNoticeDismissed] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(Boolean(supabaseConfigured));

  useEffect(() => {
    let active = true;
    apiRequest('/announcements')
      .then((data) => { if (active) setAnnouncements(data.announcements || []); })
      .catch(() => { if (active) setNotice('Latest announcements could not be loaded.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!supabase) { setLoading(false); return undefined; }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setPageError(error.message);
      if (active) { setSession(data?.session || null); setLoading(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const refreshDashboard = useCallback(async (currentSession = session) => {
    if (!currentSession?.access_token) return;
    const data = await apiRequest('/me/dashboard', { token: currentSession.access_token });
    setDashboard(data);
    const role = data.profile?.role;
    setView(OFFICER_ROLES.has(role) ? getOfficerView(role) : 'member');
    return data;
  }, [session]);

  useEffect(() => {
    if (!session) { setDashboard(null); setView('landing'); return; }
    let active = true;
    setBusy(true);
    setPageError('');
    refreshDashboard(session).catch((error) => {
      if (active) setPageError(error.message);
    }).finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [session, refreshDashboard]);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setPageError('');
    const data = new FormData(event.currentTarget);
    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({
        email: data.get('email'),
        password: data.get('password'),
      });
      if (error) { setPageError(error.message); return; }

      if (modal === 'officer-login') {
        try {
          const result = await apiRequest('/me/dashboard', { token: authData.session.access_token });
          if (!OFFICER_ROLES.has(result.profile?.role)) {
            await supabase.auth.signOut();
            setPageError('This account does not have BOD/officer access. Use an account with an officer role.');
          } else {
            setModal(null);
          }
        } catch (error) {
          await supabase.auth.signOut();
          throw error;
        }
      } else {
        setModal(null);
      }
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBusy(false);
    }
  }

  // ── Email OTP verification before membership application ──────────────
  async function sendVerificationOtp(event) {
    event.preventDefault();
    setOtpBusy(true);
    setOtpError('');
    const email = new FormData(event.currentTarget).get('verifyEmail').trim();
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false }, // only verify, don't create auth account
      });
      // Supabase returns no error even if email doesn't exist (security); that's fine —
      // we just need the email confirmed before the application form opens.
      if (error && !error.message.includes('not found')) throw error;
      setVerifyEmail(email);
      setOtpSent(true);
      setModal('apply-otp');
    } catch (err) {
      setOtpError(err.message);
    } finally {
      setOtpBusy(false);
    }
  }

  async function confirmOtp(event) {
    event.preventDefault();
    setOtpBusy(true);
    setOtpError('');
    const token = new FormData(event.currentTarget).get('otp').trim();
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: verifyEmail,
        token,
        type: 'magiclink',
      });
      if (error) throw error;
      // OTP verified — immediately sign out the temp session and open the apply form
      await supabase.auth.signOut();
      setModal('apply');
    } catch (err) {
      setOtpError(err.message || 'Invalid or expired code. Please try again.');
    } finally {
      setOtpBusy(false);
    }
  }

  async function submitApplication(event) {
    event.preventDefault();
    setBusy(true);
    setPageError('');
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest('/membership-applications', {
        method: 'POST',
        body: JSON.stringify({
          fullName: form.get('fullName'),
          email: form.get('email'),
          phone: form.get('phone'),
          address: form.get('address'),
          farmDetails: form.get('farmDetails'),
        }),
      });
      setModal(null);
      setNotice('Your membership application was submitted for cooperative officer review.');
    } catch (error) {
      setPageError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function runMemberAction(path, body, method = 'POST') {
    setBusy(true);
    setPageError('');
    try {
      const result = await apiRequest(path, { method, token: session?.access_token, body: JSON.stringify(body) });
      await refreshDashboard();
      setNotice(result.message || 'Your request was recorded.');
      return result;
    } catch (error) {
      setPageError(error.message);
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function runOfficerAction({ path, method = 'POST', body, formData }) {
    setBusy(true);
    setPageError('');
    try {
      const opts = { method, token: session?.access_token };
      if (formData) opts.body = formData;
      else if (body !== undefined) opts.body = JSON.stringify(body);
      return await apiRequest(path, opts);
    } catch (error) {
      setPageError(error.message);
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function refreshOfficer() {
    setBusy(true);
    setPageError('');
    try {
      const data = await apiRequest('/officer/overview', { token: session?.access_token });
      setDashboard((current) => ({ ...current, officerOverview: data }));
    } catch (error) {
      setPageError(error.message);
      throw error;
    } finally {
      setBusy(false);
    }
  }

  async function completeInitialPasswordSetup(currentSession) {
    await refreshDashboard(currentSession);
  }

  useEffect(() => {
    const isOfficerView = ['officer', 'treasurer', 'secretary'].includes(view);
    if (isOfficerView && session && !dashboard?.officerOverview) {
      refreshOfficer().catch(() => {});
    }
  }, [view, session, dashboard?.officerOverview]);

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setPageError(error.message);
    else { setDashboard(null); setNotice(''); setView('landing'); }
  }

  const errorBanner = (dismissible = true) => pageError ? (
    <div role="alert" className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-800 shadow-lg">
      {pageError}
      {dismissible && <button onClick={() => setPageError('')} className="ml-3 font-bold underline">Dismiss</button>}
    </div>
  ) : null;

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center gap-3 bg-coop-50 text-sm font-semibold text-coop-800">
      <LoaderCircle className="animate-spin" /> Connecting securely…
    </div>
  );
  if (session && !dashboard && !pageError) return (
    <div className="flex min-h-screen items-center justify-center gap-3 bg-coop-50 text-sm font-semibold text-coop-800">
      <LoaderCircle className="animate-spin" /> Loading your cooperative portal…
    </div>
  );
  if (session && dashboard?.profile?.must_change_password) {
    return <InitialPasswordSetup supabase={supabase} session={session} onComplete={completeInitialPasswordSetup} onSignOut={signOut} />;
  }

  const overviewData = dashboard?.officerOverview || {
    profile: dashboard?.profile,
    members: [], applications: [], loans: [], transactions: [],
    depositNotices: [], summary: {},
  };

  if (session && dashboard && view === 'officer') {
    return (
      <>
        <AdminDashboard
          overview={overviewData}
          busy={busy}
          onRefresh={refreshOfficer}
          onAction={runOfficerAction}
          onSignOut={signOut}
          onBack={() => setView('landing')}
        />
        {errorBanner()}
      </>
    );
  }

  if (session && dashboard && view === 'treasurer') {
    return (
      <>
        <TreasurerDashboard
          overview={overviewData}
          busy={busy}
          onRefresh={refreshOfficer}
          onAction={runOfficerAction}
          onSignOut={signOut}
          onBack={() => setView('landing')}
        />
        {errorBanner()}
      </>
    );
  }

  if (session && dashboard && view === 'secretary') {
    return (
      <>
        <SecretaryDashboard
          overview={overviewData}
          busy={busy}
          onRefresh={refreshOfficer}
          onAction={runOfficerAction}
          onSignOut={signOut}
          onBack={() => setView('landing')}
          announcements={announcements}
          onAnnouncementsChange={setAnnouncements}
        />
        {errorBanner()}
      </>
    );
  }

  if (session && dashboard && view === 'member') {
    return (
      <>
        <MemberPortal
          dashboard={dashboard}
          busy={busy}
          onLoanSubmit={(body) => runMemberAction('/loans', body)}
          onDepositNotice={(body) => runMemberAction('/deposit-notices', body)}
          onProfileUpdate={(body) => runMemberAction('/me/profile', body, 'PATCH')}
          onSavingsDeposit={(body) => runMemberAction('/me/savings/deposit', body)}
          onSavingsWithdraw={(body) => runMemberAction('/me/savings/withdraw', body)}
          onPayLoanFromSavings={(body) => runMemberAction('/me/savings/pay-loan', body)}
          onSignOut={signOut}
          onBack={() => setView('landing')}
        />
        {errorBanner()}
      </>
    );
  }

  return (
    <>
      <LandingPage
        onLogin={() => { setPageError(''); setModal('login'); }}
        onOfficerLogin={() => { setPageError(''); setModal('officer-login'); }}
        onApply={() => { setPageError(''); setOtpError(''); setOtpSent(false); setVerifyEmail(''); setModal('apply-verify'); }}
        announcements={announcements}
        notice={
          !supabaseConfigured && !configNoticeDismissed
            ? 'Supabase is not configured. Copy .env.example to .env and add your project URL and keys to enable login.'
            : notice
        }
        onDismissNotice={() => { setNotice(''); setConfigNoticeDismissed(true); }}
      />
      {!modal && errorBanner()}

      {/* ── Login modals ── */}
      {(modal === 'login' || modal === 'officer-login') && (
        <Modal
          title={modal === 'officer-login' ? 'BOD / Officer Login' : 'Member Login'}
          onClose={() => { setModal(null); setPageError(''); }}
        >
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-coop-100 bg-coop-50 p-4">
            {modal === 'officer-login'
              ? <ShieldCheck size={18} className="mt-0.5 shrink-0 text-coop-700" />
              : <Users size={18} className="mt-0.5 shrink-0 text-coop-700" />}
            <p className="text-xs leading-5 text-coop-900">
              {modal === 'officer-login'
                ? 'Sign in with a BOD or officer account (Admin, Treasurer, Secretary, Chairperson).'
                : 'Sign in with your member account to access your savings, loans, and profile.'}
            </p>
          </div>
          <form className="space-y-4" onSubmit={signIn}>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Email address</label>
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-coop-600 focus:outline-none focus:ring-1 focus:ring-coop-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Password</label>
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-coop-600 focus:outline-none focus:ring-1 focus:ring-coop-600"
              />
            </div>
            {pageError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{pageError}</p>}
            <button
              disabled={busy || !supabaseConfigured}
              className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white shadow hover:bg-coop-950 disabled:cursor-not-allowed disabled:opacity-50 transition"
            >
              {busy ? 'Signing in…' : modal === 'officer-login' ? 'Sign in to Officer Dashboard' : 'Sign in to Member Portal'}
            </button>
            {!supabaseConfigured && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Login is unavailable until Supabase environment settings are configured.
              </p>
            )}
          </form>
        </Modal>
      )}

      {/* ── Step 1: Enter email to verify ── */}
      {modal === 'apply-verify' && (
        <Modal title="Verify Your Email" onClose={() => { setModal(null); setOtpError(''); }}>
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-coop-100 bg-coop-50 p-4">
            <Mail size={18} className="mt-0.5 shrink-0 text-coop-700" />
            <p className="text-xs leading-5 text-coop-900">
              Before submitting your membership application, we need to verify your email address. We'll send a one-time code to your inbox.
            </p>
          </div>
          <form className="space-y-4" onSubmit={sendVerificationOtp}>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Your email address</label>
              <input
                name="verifyEmail"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-coop-600 focus:outline-none focus:ring-1 focus:ring-coop-600"
              />
            </div>
            {otpError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{otpError}</p>}
            <button
              disabled={otpBusy || !supabaseConfigured}
              className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white shadow hover:bg-coop-950 disabled:opacity-50 transition"
            >
              {otpBusy ? 'Sending code…' : 'Send verification code'}
            </button>
            {!supabaseConfigured && (
              <p className="text-xs text-amber-700">Email verification requires Supabase to be configured.</p>
            )}
          </form>
        </Modal>
      )}

      {/* ── Step 2: Enter OTP code ── */}
      {modal === 'apply-otp' && (
        <Modal title="Enter Verification Code" onClose={() => { setModal(null); setOtpError(''); }}>
          <div className="mb-5 flex items-start gap-3 rounded-2xl border border-coop-100 bg-coop-50 p-4">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-coop-700" />
            <p className="text-xs leading-5 text-coop-900">
              A 6-digit verification code was sent to <strong>{verifyEmail}</strong>. Enter it below to continue.
            </p>
          </div>
          <form className="space-y-4" onSubmit={confirmOtp}>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Verification code</label>
              <input
                name="otp"
                type="text"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                autoComplete="one-time-code"
                placeholder="123456"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-3 text-center text-xl font-bold tracking-[0.5em] focus:border-coop-600 focus:outline-none focus:ring-1 focus:ring-coop-600"
              />
            </div>
            {otpError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{otpError}</p>}
            <button
              disabled={otpBusy}
              className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white shadow hover:bg-coop-950 disabled:opacity-50 transition"
            >
              {otpBusy ? 'Verifying…' : 'Verify & continue'}
            </button>
            <button
              type="button"
              onClick={() => { setModal('apply-verify'); setOtpSent(false); setOtpError(''); }}
              className="w-full text-xs text-coop-700 underline hover:text-coop-950"
            >
              Didn't receive a code? Go back
            </button>
          </form>
        </Modal>
      )}

      {/* ── Step 3: Membership application form (email already verified) ── */}
      {modal === 'apply' && (
        <Modal title="Apply to Join NProFaCo" onClose={() => { setModal(null); setPageError(''); }} wide>
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            <CheckCircle2 size={14} /> Email verified: <span className="font-bold">{verifyEmail}</span>
          </div>
          <p className="mb-4 text-sm leading-6 text-slate-600">
            Submit your contact and farm information for officer review. Membership fees and supporting documents are verified in person at the cooperative office.
          </p>
          <form className="grid gap-4 sm:grid-cols-2" onSubmit={submitApplication}>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Full name
              <input name="fullName" required maxLength="160" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Email
              <input name="email" type="email" required maxLength="254" defaultValue={verifyEmail} className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-slate-50" readOnly />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Phone
              <input name="phone" maxLength="30" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Address / sitio in Barcenaga
              <input name="address" required maxLength="250" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
              Farm details / crops
              <textarea name="farmDetails" maxLength="500" rows="3" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
            </label>
            {pageError && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{pageError}</p>}
            <button disabled={busy} className="rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">
              {busy ? 'Submitting…' : 'Submit application for review'}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
