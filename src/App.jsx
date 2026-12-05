import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, LockKeyhole } from 'lucide-react';
import LandingPage from './components/LandingPage.jsx';
import MemberPortal from './components/MemberPortal.jsx';
import AdminDashboard from './components/AdminDashboard.jsx';
import InitialPasswordSetup from './components/InitialPasswordSetup.jsx';
import Modal from './components/Modal.jsx';
import { apiRequest } from './lib/api.js';
import { supabase, supabaseConfigured } from './lib/supabase.js';

export default function App() {
  const [session, setSession] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [view, setView] = useState('landing');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pageError, setPageError] = useState('');
  const [notice, setNotice] = useState('');
  const [configNoticeDismissed, setConfigNoticeDismissed] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(Boolean(supabaseConfigured));

  useEffect(() => {
    let active = true;
    apiRequest('/announcements')
      .then((data) => {
        if (active) setAnnouncements(data.announcements || []);
      })
      .catch(() => {
        if (active) setNotice('Latest announcements could not be loaded. Please contact the cooperative office for current notices.');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) setPageError(error.message);
      if (active) {
        setSession(data?.session || null);
        setLoading(false);
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const refreshDashboard = useCallback(async (currentSession = session) => {
    if (!currentSession?.access_token) return;
    const data = await apiRequest('/me/dashboard', { token: currentSession.access_token });
    setDashboard(data);
    setView(data.profile?.role && data.profile.role !== 'member' ? 'officer' : 'member');
    return data;
  }, [session]);

  useEffect(() => {
    if (!session) {
      setDashboard(null);
      setView('landing');
      return;
    }
    let active = true;
    setBusy(true);
    setPageError('');
    refreshDashboard(session).catch((error) => {
      if (active) setPageError(error.message);
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [session, refreshDashboard]);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setPageError('');
    const data = new FormData(event.currentTarget);
    try {
      const { data: authData, error } = await supabase.auth.signInWithPassword({ email: data.get('email'), password: data.get('password') });
      if (error) setPageError(error.message);
      else if (modal === 'officer-login') {
        const officerRoles = ['treasurer', 'secretary', 'chairperson', 'admin'];
        try {
          const result = await apiRequest('/me/dashboard', { token: authData.session.access_token });
          if (!officerRoles.includes(result.profile?.role)) {
            const { error: signOutError } = await supabase.auth.signOut();
            if (signOutError) throw signOutError;
            setPageError('This account does not have officer access. Use an account assigned an officer role.');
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

  async function runOfficerAction({ path, method = 'POST', body }) {
    setBusy(true);
    setPageError('');
    try {
      return await apiRequest(path, { method, token: session?.access_token, body: body ? JSON.stringify(body) : undefined });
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
    if (view === 'officer' && session && !dashboard?.officerOverview) refreshOfficer().catch(() => {});
  }, [view, session, dashboard?.officerOverview]);

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) setPageError(error.message);
    else {
      setDashboard(null);
      setNotice('');
      setView('landing');
    }
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center gap-3 bg-coop-50 text-sm font-semibold text-coop-800"><LoaderCircle className="animate-spin" /> Connecting securely…</div>;
  if (session && !dashboard && !pageError) return <div className="flex min-h-screen items-center justify-center gap-3 bg-coop-50 text-sm font-semibold text-coop-800"><LoaderCircle className="animate-spin" /> Loading your cooperative portal…</div>;
  if (session && dashboard?.profile?.must_change_password) {
    return <InitialPasswordSetup supabase={supabase} session={session} onComplete={completeInitialPasswordSetup} onSignOut={signOut} />;
  }

  const visibleError = pageError && !modal ? <div role="alert" className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-800 shadow-lg">{pageError}<button onClick={() => setPageError('')} className="ml-3 font-bold underline">Dismiss</button></div> : null;
  if (session && dashboard && view === 'officer') {
    return <><AdminDashboard overview={dashboard.officerOverview || { profile: dashboard.profile, members: [], applications: [], loans: [], transactions: [], depositNotices: [], summary: {} }} busy={busy} onRefresh={refreshOfficer} onAction={runOfficerAction} onSignOut={signOut} onBack={() => setView('landing')} />{pageError && <div role="alert" className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-xl border border-red-200 bg-white px-4 py-3 text-sm text-red-800 shadow-lg">{pageError}<button onClick={() => setPageError('')} className="ml-3 font-bold underline">Dismiss</button></div>}</>;
  }
  if (session && dashboard && view === 'member') {
    return <><MemberPortal dashboard={dashboard} busy={busy} onLoanSubmit={(body) => runMemberAction('/loans', body)} onDepositNotice={(body) => runMemberAction('/deposit-notices', body)} onProfileUpdate={(body) => runMemberAction('/me/profile', body, 'PATCH')} onSignOut={signOut} onBack={() => setView('landing')} />{visibleError}</>;
  }

  return (
    <>
      <LandingPage onLogin={() => { setPageError(''); setModal('login'); }} onOfficerLogin={() => { setPageError(''); setModal('officer-login'); }} onApply={() => { setPageError(''); setModal('apply'); }} announcements={announcements} notice={!supabaseConfigured && !configNoticeDismissed ? 'Supabase is not configured. Copy .env.example to .env and add your project URL and keys to enable member login and data services.' : notice} onDismissNotice={() => { setNotice(''); setConfigNoticeDismissed(true); }} />
      {visibleError}
      {(modal === 'login' || modal === 'officer-login') && <Modal title={modal === 'officer-login' ? 'Officer login' : 'Member login'} onClose={() => setModal(null)}><div className="mb-4 flex items-start gap-2 rounded-xl border border-coop-100 bg-coop-50 p-3 text-xs leading-5 text-coop-950"><LockKeyhole size={15} className="mt-0.5 shrink-0" />{modal === 'officer-login' ? 'Sign in with a Supabase account assigned the treasurer, secretary, chairperson or admin role.' : 'Use the account issued for your cooperative role. Access and data are protected by role-based permissions.'}</div><form className="space-y-4" onSubmit={signIn}><label className="block text-xs font-bold text-slate-700">Email<input name="email" type="email" autoComplete="username" required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold text-slate-700">Password<input name="password" type="password" autoComplete="current-password" required className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>{pageError && <p role="alert" className="text-xs text-red-700">{pageError}</p>}<button disabled={busy || !supabaseConfigured} className="w-full rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Signing in…' : modal === 'officer-login' ? 'Sign in to officer dashboard' : 'Sign in securely'}</button>{!supabaseConfigured && <p className="text-xs text-amber-800">Login is unavailable until Supabase environment settings are added.</p>}</form></Modal>}
      {modal === 'apply' && <Modal title="Apply to join NProFaCo" onClose={() => setModal(null)} wide><p className="mb-4 text-sm leading-6 text-slate-600">Submit your contact and farm information for officer review. Membership fees and supporting documents are verified in person.</p><form className="grid gap-4 sm:grid-cols-2" onSubmit={submitApplication}><label className="block text-xs font-bold text-slate-700 sm:col-span-2">Full name<input name="fullName" required maxLength="160" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold text-slate-700">Email<input name="email" type="email" required maxLength="254" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold text-slate-700">Phone<input name="phone" maxLength="30" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold text-slate-700 sm:col-span-2">Address / sitio in Barcenaga<input name="address" required maxLength="250" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label><label className="block text-xs font-bold text-slate-700 sm:col-span-2">Farm details / crops<textarea name="farmDetails" maxLength="500" rows="3" className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>{pageError && <p role="alert" className="text-xs text-red-700 sm:col-span-2">{pageError}</p>}<button disabled={busy} className="rounded-xl bg-coop-800 py-3 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{busy ? 'Submitting…' : 'Submit application for review'}</button></form></Modal>}
    </>
  );
}
