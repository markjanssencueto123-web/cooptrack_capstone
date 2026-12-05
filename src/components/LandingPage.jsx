import { useState } from 'react';
import {
  ArrowRight, BadgeCheck, Banknote, CalendarDays, CheckCircle2, ChevronRight,
  Clock, HandCoins, Landmark, Leaf, LogIn, Mail, Menu, MapPin, Phone,
  ShieldCheck, Sprout, Users, WalletCards, X,
} from 'lucide-react';
import Modal from './Modal.jsx';

const services = [
  { icon: Users, title: 'Membership Records', text: 'Member applications, eligibility and cooperative classifications in one place.' },
  { icon: Landmark, title: 'Share Capital & Savings', text: 'Track paid-up capital, savings balances, earned interest and verified deposits.' },
  { icon: HandCoins, title: 'Agricultural Loans', text: 'Review farm loan applications and monitor repayments with clear balances.' },
  { icon: ShieldCheck, title: 'Transparent Reporting', text: 'Timestamped activity records and financial summaries for cooperative officers.' },
];

export default function LandingPage({ onLogin, onOfficerLogin, onApply, notice, onDismissNotice, announcements = [] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const displayedAnnouncements = announcements.length ? announcements : [{
    id: 'annual-meeting',
    title: 'Annual financial report & patronage refund briefing',
    body: 'All Regular and Contributing Farmer Members are invited to the NProFaCo Covered Court in Barcenaga on December 12, 2026 at 8:00 AM for the annual financial report and patronage refund briefing.',
    published_at: null,
  }];
  return (
    <div className="min-h-screen">
      {notice && <div role="status" className="bg-coop-950 px-4 py-2 text-center text-sm text-white">{notice}<button className="ml-3 underline" onClick={onDismissNotice}>Dismiss</button></div>}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#home" className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-coop-700 to-coop-950 text-white shadow-md"><Sprout size={24} /></span>
            <span><span className="font-display text-lg font-extrabold tracking-tight text-coop-950">COOPTRACK</span><span className="ml-2 rounded-full bg-coop-100 px-2 py-1 text-[10px] font-bold uppercase text-coop-800">e-Portal</span><span className="block text-[11px] text-slate-500">Naujan Progressive Farmers Cooperative</span></span>
          </a>
          <nav className="hidden items-center gap-7 lg:flex">
            <a className="text-sm font-semibold text-coop-800" href="#home">Home</a>
            <a className="text-sm text-slate-600 hover:text-coop-800" href="#about">About</a>
            <a className="text-sm text-slate-600 hover:text-coop-800" href="#services">Services</a>
            <a className="text-sm text-slate-600 hover:text-coop-800" href="#announcements">Announcements</a>
            <a className="text-sm text-slate-600 hover:text-coop-800" href="#contact">Contact</a>
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            <button onClick={onApply} className="rounded-xl border border-coop-200 bg-coop-50 px-4 py-2.5 text-sm font-bold text-coop-800 hover:bg-coop-100">Join Cooperative</button>
            <button onClick={onLogin} className="flex items-center gap-2 rounded-xl bg-coop-800 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-coop-950"><LogIn size={16} /> Member Login</button>
            <button onClick={onOfficerLogin} className="flex items-center gap-2 rounded-xl border border-coop-800 px-4 py-2.5 text-sm font-bold text-coop-800 hover:bg-coop-50"><ShieldCheck size={16} /> Officer Login</button>
          </div>
          <button className="rounded-xl p-2 text-slate-600 lg:hidden" aria-label={menuOpen ? 'Close menu' : 'Open menu'} onClick={() => setMenuOpen((open) => !open)}>{menuOpen ? <X /> : <Menu />}</button>
        </div>
        {menuOpen && <div className="space-y-1 border-t border-slate-100 bg-white px-4 py-4 md:hidden">
          {['Home', 'About', 'Services', 'Announcements', 'Contact'].map((item) => <a key={item} onClick={() => setMenuOpen(false)} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-coop-50" href={`#${item.toLowerCase()}`}>{item}</a>)}
          <button onClick={() => { setMenuOpen(false); onApply(); }} className="mt-2 w-full rounded-xl bg-coop-50 px-3 py-2.5 text-sm font-bold text-coop-800">Join Cooperative</button>
          <button onClick={() => { setMenuOpen(false); onLogin(); }} className="w-full rounded-xl bg-coop-800 px-3 py-2.5 text-sm font-bold text-white">Member Login</button>
          <button onClick={() => { setMenuOpen(false); onOfficerLogin(); }} className="w-full rounded-xl border border-coop-800 px-3 py-2.5 text-sm font-bold text-coop-800">Officer Login</button>
        </div>}
      </header>

      <main>
        <section id="home" className="hero-wash overflow-hidden border-b border-coop-100">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
            <div className="space-y-6 lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-coop-200 bg-coop-100/80 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-coop-950"><span className="h-2 w-2 animate-pulse rounded-full bg-coop-600" /> NProFaCo digital portal</span>
              <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl lg:text-[3.35rem]">Managing our cooperative <span className="text-coop-800">better together.</span></h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">COOPTRACK provides a centralized, transparent way to manage membership, savings, share capital, agricultural loans and financial records for the farming community of Naujan.</p>
              <div className="flex flex-wrap gap-3 pt-1">
                <button onClick={onLogin} className="flex items-center gap-2 rounded-xl bg-coop-800 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-coop-800/20 transition hover:-translate-y-0.5 hover:bg-coop-950">Access Member Portal <ArrowRight size={17} /></button>
                <button onClick={onOfficerLogin} className="flex items-center gap-2 rounded-xl border border-coop-800 bg-white px-5 py-3.5 text-sm font-bold text-coop-800 shadow-sm hover:bg-coop-50"><ShieldCheck size={16} /> Officer Login</button>
                <a href="#services" className="rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-bold text-coop-950 shadow-sm hover:border-coop-300 hover:bg-coop-50">Explore services</a>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-3 text-xs font-semibold text-slate-600"><span className="flex items-center gap-1.5"><BadgeCheck size={15} className="text-coop-700" /> Officer-verified records</span><span className="flex items-center gap-1.5"><ShieldCheck size={15} className="text-coop-700" /> Role-protected access</span><span className="flex items-center gap-1.5"><Banknote size={15} className="text-coop-700" /> In-person payments only</span></div>
            </div>
            <div className="lg:col-span-5">
              <div className="relative overflow-hidden rounded-[2rem] border border-coop-100 bg-white p-8 shadow-soft sm:p-10">
                <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-r from-coop-600 via-coop-800 to-amber-400" />
                <div className="mx-auto flex h-36 w-36 items-center justify-center rounded-full border-[5px] border-coop-700 bg-gradient-to-br from-coop-50 to-emerald-100 text-coop-800 shadow-inner sm:h-40 sm:w-40"><Leaf size={72} strokeWidth={1.5} /></div>
                <div className="mx-auto -mt-2 w-fit rounded-full bg-coop-800 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-white">Naujan • Oriental Mindoro</div>
                <div className="mt-6 text-center">
                  <h2 className="font-display text-xl font-extrabold leading-snug text-slate-900 sm:text-2xl">Naujan Progressive Farmers Cooperative</h2>
                  <p className="mt-1 text-sm font-bold text-coop-700">(NProFaCo)</p>
                  <p className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-600 sm:text-sm"><MapPin size={16} className="text-coop-700" /> Barcenaga, Naujan, Oriental Mindoro</p>
                </div>
                <div className="mt-7 grid grid-cols-3 border-t border-slate-100 pt-5 text-center">
                  <div><p className="font-display text-xl font-extrabold text-coop-800">Member-led</p><p className="mt-1 text-[11px] text-slate-500">Community first</p></div>
                  <div className="border-x border-slate-100"><p className="font-display text-xl font-extrabold text-coop-800">2%</p><p className="mt-1 text-[11px] text-slate-500">Monthly loan rate</p></div>
                  <div><p className="font-display text-xl font-extrabold text-coop-800">Auditable</p><p className="mt-1 text-[11px] text-slate-500">Timestamped logs</p></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="about" className="border-b border-slate-100 bg-white py-16">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div className="space-y-4">
              <span className="text-xs font-extrabold uppercase tracking-widest text-coop-700">About NProFaCo & COOPTRACK</span>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">Empowering local farmers through transparent financial stewardship</h2>
              <p className="text-sm leading-7 text-slate-600 sm:text-base">Based in Barangay Barcenaga, Naujan, Oriental Mindoro, the Naujan Progressive Farmers Cooperative supports local rice, coconut and high-value crop farmers through pooled share capital, accessible agricultural micro-loans and community savings programs.</p>
              <p className="text-sm leading-7 text-slate-600 sm:text-base">COOPTRACK brings member services, verified over-the-counter transactions and cooperative reporting into a unified portal for farmer-members and officers.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-coop-100 bg-coop-50/70 p-5"><Sprout className="mb-3 rounded-xl bg-coop-800 p-2 text-white" size={40} /><h3 className="font-bold text-slate-900">Inclusive membership</h3><p className="mt-2 text-xs leading-5 text-slate-600">Regular and Contributing Farmer Member classifications with transparent application review.</p></div>
              <div className="rounded-2xl border border-coop-100 bg-coop-50/70 p-5"><CheckCircle2 className="mb-3 rounded-xl bg-coop-800 p-2 text-white" size={40} /><h3 className="font-bold text-slate-900">Verified cash ledger</h3><p className="mt-2 text-xs leading-5 text-slate-600">Members submit deposit notices; actual cash is received and posted by an authorized officer.</p></div>
            </div>
          </div>
        </section>

        <section id="services" className="bg-slate-50 py-16 lg:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center"><span className="text-xs font-extrabold uppercase tracking-widest text-coop-700">Cooperative services</span><h2 className="mt-2 font-display text-3xl font-extrabold text-slate-900">A clearer view of your cooperative</h2><p className="mt-3 text-sm text-slate-600">Tools to keep member records organized and financial activity accountable.</p></div>
            <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{services.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-soft"><span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-coop-100 text-coop-800"><Icon size={21} /></span><h3 className="font-display font-bold text-slate-900">{title}</h3><p className="mt-2 text-xs leading-5 text-slate-600">{text}</p></article>)}</div>
          </div>
        </section>

        <section id="announcements" className="border-y border-slate-100 bg-white py-16">
          <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-4"><span className="text-xs font-extrabold uppercase tracking-widest text-coop-700">Announcements</span><h2 className="mt-2 font-display text-3xl font-extrabold text-slate-900">Stay connected with NProFaCo</h2><p className="mt-3 text-sm leading-6 text-slate-600">Watch this space for cooperative meetings, member notices and important updates.</p></div>
            <div className="space-y-4 lg:col-span-8">{displayedAnnouncements.map((announcement) => <article key={announcement.id} className="rounded-2xl border border-coop-200 bg-coop-50/70 p-6 sm:p-7">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-coop-800"><CalendarDays size={16} /> Member notice{announcement.published_at ? ` • ${new Date(announcement.published_at).toLocaleDateString('en-PH')}` : ''}</div>
              <h3 className="mt-3 font-display text-xl font-extrabold text-slate-900">{announcement.title}</h3>
              <p className="mt-3 text-sm leading-6 text-slate-600">{announcement.body}</p>
              <p className="mt-4 text-xs font-semibold text-slate-500">Posted by NProFaCo Management</p>
            </article>)}</div>
          </div>
        </section>

        <section id="contact" className="bg-coop-950 py-12 text-white">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3 lg:px-8">
            <div><p className="text-xs font-bold uppercase tracking-widest text-coop-200">Contact NProFaCo</p><h2 className="mt-1 font-display text-2xl font-extrabold">Visit the cooperative office</h2><p className="mt-3 text-sm leading-6 text-emerald-100">Naujan Progressive Farmers Cooperative (NProFaCo)</p><button onClick={onApply} className="mt-4 flex w-fit items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-coop-900 hover:bg-coop-50">Ask about membership <ChevronRight size={16} /></button></div>
            <div><h3 className="text-sm font-bold uppercase tracking-wider text-white">Cooperative office</h3><p className="mt-3 flex items-start gap-2 text-sm leading-6 text-emerald-100"><MapPin size={16} className="mt-1 shrink-0 text-coop-300" /> Barangay Barcenaga, Naujan, Oriental Mindoro 5204, Philippines</p><p className="mt-2 flex items-center gap-2 text-sm text-emerald-100"><Clock size={16} className="text-coop-300" /> Monday–Saturday: 8:00 AM–4:00 PM</p></div>
            <div><h3 className="text-sm font-bold uppercase tracking-wider text-white">Contact & inquiries</h3><a href="tel:+630432884192" className="mt-3 flex items-center gap-2 text-sm text-emerald-100 hover:text-white"><Phone size={16} className="text-coop-300" /> +63 (043) 288-4192 / 0917-542-8831</a><a href="mailto:secretariat@nprofaco-naujan.coop.ph" className="mt-2 flex items-center gap-2 break-all text-sm text-emerald-100 hover:text-white"><Mail size={16} className="shrink-0 text-coop-300" /> secretariat@nprofaco-naujan.coop.ph</a></div>
          </div>
        </section>
      </main>
      <footer className="bg-coop-950 px-4 pb-7 text-center text-xs text-emerald-100/75"><div className="mx-auto max-w-7xl border-t border-white/10 pt-5">© {new Date().getFullYear()} Naujan Progressive Farmers Cooperative (NProFaCo). COOPTRACK e-Portal.</div></footer>
    </div>
  );
}
