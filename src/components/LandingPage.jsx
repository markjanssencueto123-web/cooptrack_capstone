import { useState } from 'react';
import {
  ArrowRight, BadgeCheck, Banknote, CalendarDays, CheckCircle2, ChevronRight,
  Clock, HandCoins, Landmark, LogIn, Mail, MapPin, Menu, Phone,
  PiggyBank, ShieldCheck, Sprout, Users, WalletCards, X,
} from 'lucide-react';

// ─────────────────────────────────────────────────────────────
// KB Property–inspired layout:
//   1. Sticky minimal nav
//   2. Full-width hero — centered tagline + CTA buttons
//   3. Two primary action cards (Member Portal / BOD Login)
//   4. 4-column services strip
//   5. Full-width About block
//   6. Announcements
//   7. Contact footer strip
// ─────────────────────────────────────────────────────────────

const BG = 'linear-gradient(160deg, #071a0f 0%, #0f3320 45%, #071a0f 100%)';

export default function LandingPage({ onLogin, onOfficerLogin, onApply, notice, onDismissNotice, announcements = [] }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const displayedAnnouncements = announcements.length ? announcements : [{
    id: 'default',
    title: 'Annual financial report & patronage refund briefing',
    body: 'All Regular and Contributing Farmer Members are invited to the NProFaCo Covered Court in Barcenaga on December 12, 2026 at 8:00 AM for the annual financial report and patronage refund briefing.',
    published_at: null,
  }];

  return (
    <div className="min-h-screen font-sans" style={{ background: BG }}>

      {/* ── Notice banner ── */}
      {notice && (
        <div role="status" className="bg-coop-950 px-4 py-2.5 text-center text-xs font-semibold text-green-100">
          {notice}
          <button className="ml-3 underline opacity-70 hover:opacity-100" onClick={onDismissNotice}>Dismiss</button>
        </div>
      )}

      {/* ══════════════════════════════════════════
          NAV  — KB Property style: logo left,
          links center, login buttons right
      ══════════════════════════════════════════ */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/40 backdrop-blur-md">
        <div className="mx-auto flex h-[70px] max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">

          {/* Logo */}
          <a href="#home" className="flex shrink-0 items-center gap-3">
            <img src="/cooptrack-logo.png" alt="COOPTRACK" className="h-9 w-9 rounded-lg object-contain" />
            <div className="leading-none">
              <p className="font-display text-sm font-extrabold uppercase tracking-widest text-white sm:text-base">COOPTRACK</p>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-green-300/70">NProFaCo e-Portal</p>
            </div>
          </a>

          {/* Desktop centre nav */}
          <nav className="hidden items-center gap-8 lg:flex">
            {['Home', 'Services', 'About', 'Announcements', 'Contact'].map((item) => (
              <a
                key={item}
                href={`#${item.toLowerCase()}`}
                className="text-[13px] font-semibold text-green-100/80 transition hover:text-white"
              >
                {item}
              </a>
            ))}
          </nav>

          {/* Desktop right CTAs */}
          <div className="hidden items-center gap-2 lg:flex">
            <button
              onClick={onApply}
              className="rounded-lg border border-white/20 px-4 py-2 text-[13px] font-bold text-green-100 transition hover:bg-white/10"
            >
              Join
            </button>
            <button
              onClick={onLogin}
              className="flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-[13px] font-bold text-coop-950 shadow transition hover:bg-green-50"
            >
              <LogIn size={14} /> Member Login
            </button>
            <button
              onClick={onOfficerLogin}
              className="flex items-center gap-1.5 rounded-lg border border-white/25 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-white/10"
            >
              <ShieldCheck size={14} /> BOD Login
            </button>
          </div>

          {/* Hamburger */}
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-2 text-green-100 hover:bg-white/10 lg:hidden"
            aria-label="Toggle menu"
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {/* Mobile drawer */}
        {menuOpen && (
          <div className="border-t border-white/10 bg-black/50 px-5 pb-5 pt-4 backdrop-blur-md lg:hidden">
            <div className="mb-3 flex flex-col gap-1">
              {['Home', 'Services', 'About', 'Announcements', 'Contact'].map((item) => (
                <a
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-green-100 hover:bg-white/10"
                >
                  {item}
                </a>
              ))}
            </div>
            <div className="flex flex-col gap-2 border-t border-white/10 pt-3">
              <button onClick={() => { setMenuOpen(false); onApply(); }} className="w-full rounded-xl border border-white/20 py-2.5 text-sm font-bold text-green-100">Join Cooperative</button>
              <button onClick={() => { setMenuOpen(false); onLogin(); }} className="w-full rounded-xl bg-white py-2.5 text-sm font-bold text-coop-950">Member Login</button>
              <button onClick={() => { setMenuOpen(false); onOfficerLogin(); }} className="w-full rounded-xl border border-white/25 py-2.5 text-sm font-bold text-white">BOD Login</button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* ══════════════════════════════════════════
            HERO — full-width, centered, large type
            Mirrors KB Property's hero exactly
        ══════════════════════════════════════════ */}
        <section id="home" className="relative flex min-h-[82vh] flex-col items-center justify-center overflow-hidden px-5 py-24 text-center sm:py-32">

          {/* subtle radial glow behind hero text */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[500px] w-[700px] rounded-full bg-green-800/20 blur-[120px]" />
          </div>

          <div className="relative z-10 mx-auto max-w-4xl space-y-7">
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 rounded-full border border-green-400/25 bg-white/5 px-4 py-1.5 text-[11px] font-bold uppercase tracking-widest text-green-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
              NProFaCo • Barcenaga, Naujan
            </div>

            {/* Main headline — KB Property uses big, bold, single-colour headline */}
            <h1 className="font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
              Whether you are looking to<br className="hidden sm:block" />
              <span className="text-green-300"> save, borrow, or grow</span>
              <br className="hidden sm:block" /> our cooperative is here to help.
            </h1>

            {/* Sub-copy */}
            <p className="mx-auto max-w-2xl text-base leading-relaxed text-green-100/70 sm:text-lg">
              We work closely with our farmer-members to tailor cooperative financial services to their personal needs.
              Since day one, we have believed that our members' best interests are our best interests.
            </p>

            {/* Primary CTAs — KB Property style: two equal pill buttons */}
            <div className="flex flex-wrap justify-center gap-4 pt-2">
              <button
                onClick={onLogin}
                className="flex items-center gap-2 rounded-full bg-white px-8 py-4 text-sm font-extrabold text-coop-950 shadow-lg transition hover:-translate-y-0.5 hover:bg-green-50 hover:shadow-xl"
              >
                Access Member Portal <ArrowRight size={16} />
              </button>
              <button
                onClick={onApply}
                className="flex items-center gap-2 rounded-full border-2 border-white/30 bg-transparent px-8 py-4 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-white/10"
              >
                Join the Cooperative <ChevronRight size={16} />
              </button>
            </div>

            {/* Trust badges */}
            <div className="flex flex-wrap justify-center gap-6 pt-4 text-xs font-semibold text-green-200/60">
              <span className="flex items-center gap-1.5"><BadgeCheck size={14} className="text-green-400" /> Officer-verified records</span>
              <span className="flex items-center gap-1.5"><ShieldCheck size={14} className="text-green-400" /> Role-protected access</span>
              <span className="flex items-center gap-1.5"><Banknote size={14} className="text-green-400" /> In-person payments only</span>
            </div>
          </div>

          {/* Scroll hint */}
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce opacity-40">
            <div className="h-8 w-5 rounded-full border-2 border-white/40 p-1">
              <div className="h-1.5 w-1.5 rounded-full bg-white/60 mx-auto" />
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════
            TWO ACTION CARDS
            KB Property has two equal cards:
            "Buy A Home" and "Sell Your Home"
            We mirror that with "Member Portal"
            and "BOD / Officer Access"
        ══════════════════════════════════════════ */}
        <section id="services" className="border-y border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">

            {/* Section label */}
            <p className="mb-10 text-center text-[11px] font-extrabold uppercase tracking-widest text-green-400">
              How can we help you today?
            </p>

            {/* Two primary cards */}
            <div className="grid gap-6 sm:grid-cols-2">

              {/* Card 1 — Member Portal (mirrors "Buy A Home") */}
              <div className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm transition hover:border-green-400/30 hover:bg-white/8 sm:p-10">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-400/10 ring-1 ring-green-400/20 transition group-hover:bg-green-400/20">
                  <PiggyBank size={30} className="text-green-300" />
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">Member Portal</h2>
                <p className="mt-4 text-sm leading-7 text-green-100/70">
                  We simplify and streamline cooperative financial services — savings, share capital,
                  loan applications and repayment tracking — finding only the best solutions to help
                  you manage your cooperative account.
                </p>
                <button
                  onClick={onLogin}
                  className="mt-7 flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-extrabold text-coop-950 shadow transition hover:-translate-y-0.5 hover:bg-green-50"
                >
                  Access Member Portal <ArrowRight size={15} />
                </button>
              </div>

              {/* Card 2 — BOD Login (mirrors "Sell Your Home") */}
              <div className="group relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm transition hover:border-green-400/30 hover:bg-white/8 sm:p-10">
                <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-400/10 ring-1 ring-green-400/20 transition group-hover:bg-green-400/20">
                  <ShieldCheck size={30} className="text-green-300" />
                </div>
                <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">BOD / Officer Access</h2>
                <p className="mt-4 text-sm leading-7 text-green-100/70">
                  We specialize in transparent cooperative governance. Let our officer dashboard
                  help the Board of Directors and cooperative staff manage memberships,
                  approve loans, record savings, and generate financial reports.
                </p>
                <button
                  onClick={onOfficerLogin}
                  className="mt-7 flex items-center gap-2 rounded-full border border-white/30 px-6 py-3 text-sm font-extrabold text-white transition hover:-translate-y-0.5 hover:bg-white/10"
                >
                  Officer Dashboard <ArrowRight size={15} />
                </button>
              </div>
            </div>

            {/* 4-column micro-services strip below the two cards */}
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { icon: Users,       title: 'Membership',          text: 'Applications, eligibility, and member classifications.' },
                { icon: Landmark,    title: 'Share Capital',        text: 'Track paid-up capital and verified deposits.' },
                { icon: HandCoins,   title: 'Agricultural Loans',   text: 'Apply for loans and monitor repayment balances.' },
                { icon: WalletCards, title: 'Financial Reports',    text: 'Timestamped summaries for officers and auditors.' },
              ].map(({ icon: Icon, title, text }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/8 bg-white/[0.03] p-5 transition hover:bg-white/[0.06]"
                >
                  <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-coop-800/80 text-green-200">
                    <Icon size={17} />
                  </span>
                  <h3 className="font-display text-sm font-bold text-white">{title}</h3>
                  <p className="mt-1.5 text-xs leading-5 text-green-100/60">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════
            ABOUT — KB Property uses a full-width
            centered paragraph block, no columns.
            We follow the same layout.
        ══════════════════════════════════════════ */}
        <section id="about" className="border-b border-white/10 py-20 sm:py-28">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <p className="mb-4 text-[11px] font-extrabold uppercase tracking-widest text-green-400">About Us</p>
            <h2 className="font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl lg:text-5xl">
              A cooperative built on integrity, service, and community.
            </h2>

            <p className="mx-auto mt-7 max-w-3xl text-base leading-8 text-green-100/70 sm:text-lg">
              We are a farmers' cooperative located in Barangay Barcenaga, Naujan, Oriental Mindoro.
              With years of experience and a commitment to member satisfaction, we are proud to offer
              cooperative financial services to our farming community.
            </p>
            <p className="mx-auto mt-5 max-w-3xl text-base leading-8 text-green-100/70 sm:text-lg">
              Our cooperative supports local rice, coconut and high-value crop farmers through pooled
              share capital, accessible agricultural micro-loans and community savings programs.
              NProFaCo prides itself on integrity and ethics in every transaction — creating
              confident, well-served members.
            </p>

            {/* Three highlight stats — KB Property's card stats row */}
            <div className="mx-auto mt-12 grid max-w-2xl gap-px overflow-hidden rounded-2xl border border-white/10 sm:grid-cols-3">
              {[
                { label: 'Member-led',    sub: 'Community first' },
                { label: '2% / month',   sub: 'Agricultural loan rate' },
                { label: 'Auditable',    sub: 'Timestamped records' },
              ].map(({ label, sub }) => (
                <div key={label} className="bg-white/5 px-6 py-7 backdrop-blur-sm">
                  <p className="font-display text-xl font-extrabold text-green-300 sm:text-2xl">{label}</p>
                  <p className="mt-1 text-xs text-green-200/50">{sub}</p>
                </div>
              ))}
            </div>

            {/* About CTA */}
            <div className="mt-10 flex flex-wrap justify-center gap-4">
              <button
                onClick={onApply}
                className="flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-extrabold text-coop-950 shadow transition hover:bg-green-50"
              >
                Apply for membership <ChevronRight size={15} />
              </button>
              <a
                href="#contact"
                className="flex items-center gap-2 rounded-full border border-white/25 px-7 py-3.5 text-sm font-extrabold text-white transition hover:bg-white/10"
              >
                Contact us
              </a>
            </div>

            {/* Two mini feature cards below copy */}
            <div className="mt-14 grid gap-5 text-left sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                <Sprout className="mb-3 text-green-300" size={28} />
                <h3 className="font-bold text-white">Inclusive membership</h3>
                <p className="mt-2 text-xs leading-5 text-green-100/65">
                  Regular and Contributing Farmer Member classifications with transparent application review.
                  No matter your farm size, our cooperative pledges to always be there for you.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-sm">
                <CheckCircle2 className="mb-3 text-green-300" size={28} />
                <h3 className="font-bold text-white">Verified cash ledger</h3>
                <p className="mt-2 text-xs leading-5 text-green-100/65">
                  Members submit deposit notices; actual cash is received and confirmed by an authorized officer.
                  Every transaction is timestamped and auditable.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════
            ANNOUNCEMENTS
        ══════════════════════════════════════════ */}
        <section id="announcements" className="border-b border-white/10 py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-5 sm:px-8 lg:px-10">
            <div className="mb-10 text-center">
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-widest text-green-400">Announcements</p>
              <h2 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                Stay connected with NProFaCo
              </h2>
              <p className="mt-2 text-sm text-green-100/60">
                Cooperative meetings, member notices and important updates.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {displayedAnnouncements.map((ann) => (
                <article
                  key={ann.id}
                  className="flex flex-col rounded-2xl border border-green-400/15 bg-white/5 p-6 backdrop-blur-sm"
                >
                  <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-green-400">
                    <CalendarDays size={13} />
                    Member notice
                    {ann.published_at ? ` · ${new Date(ann.published_at).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}` : ''}
                  </div>
                  <h3 className="font-display text-base font-extrabold leading-snug text-white">{ann.title}</h3>
                  <p className="mt-3 flex-1 text-xs leading-6 text-green-100/70">{ann.body}</p>
                  <p className="mt-4 text-[10px] font-semibold text-green-200/40">Posted by NProFaCo Management</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════
            CONTACT — same 3-column footer strip
        ══════════════════════════════════════════ */}
        <section id="contact" className="bg-black/30 py-14">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 sm:px-8 md:grid-cols-3 lg:px-10">

            <div>
              <p className="mb-1 text-[10px] font-extrabold uppercase tracking-widest text-green-400">Contact Us</p>
              <h3 className="font-display text-xl font-extrabold text-white">Visit the cooperative office</h3>
              <p className="mt-3 text-sm leading-6 text-green-100/70">
                Naujan Progressive Farmers Cooperative (NProFaCo)
              </p>
              <button
                onClick={onApply}
                className="mt-5 flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-extrabold text-coop-950 shadow transition hover:bg-green-50"
              >
                Ask about membership <ChevronRight size={13} />
              </button>
            </div>

            <div>
              <h4 className="mb-4 text-[10px] font-extrabold uppercase tracking-widest text-green-400">Office location</h4>
              <p className="flex items-start gap-2 text-sm leading-6 text-green-100/70">
                <MapPin size={14} className="mt-0.5 shrink-0 text-green-400" />
                Barangay Barcenaga, Naujan, Oriental Mindoro 5204, Philippines
              </p>
              <p className="mt-3 flex items-center gap-2 text-sm text-green-100/70">
                <Clock size={14} className="shrink-0 text-green-400" />
                Monday – Saturday, 8:00 AM – 4:00 PM
              </p>
            </div>

            <div>
              <h4 className="mb-4 text-[10px] font-extrabold uppercase tracking-widest text-green-400">Get in touch</h4>
              <a href="tel:+630432884192" className="flex items-center gap-2 text-sm text-green-100/70 transition hover:text-white">
                <Phone size={14} className="shrink-0 text-green-400" />
                +63 (043) 288-4192 / 0917-542-8831
              </a>
              <a href="mailto:secretariat@nprofaco-naujan.coop.ph" className="mt-3 flex items-start gap-2 break-all text-sm text-green-100/70 transition hover:text-white">
                <Mail size={14} className="mt-0.5 shrink-0 text-green-400" />
                secretariat@nprofaco-naujan.coop.ph
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="bg-black/40 px-5 py-5 text-center">
        <div className="mx-auto max-w-6xl border-t border-white/10 pt-5 text-[11px] text-green-100/40">
          © {new Date().getFullYear()} Naujan Progressive Farmers Cooperative (NProFaCo) · COOPTRACK e-Portal
        </div>
      </footer>

    </div>
  );
}
