import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import multerPkg from 'multer';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required server environment values: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
const service = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const officerRoles = new Set(['treasurer', 'secretary', 'chairperson', 'admin']);

// ── Resend transactional email ─────────────────────────────────────────────
// Set RESEND_API_KEY in your environment. If not set, emails are skipped
// gracefully (logged to console only).
const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null;
const EMAIL_FROM = process.env.EMAIL_FROM || 'NProFaCo COOPTRACK <no-reply@nprofaco.coop>';

async function sendTransactionEmail({ to, name, subject, heading, lines, amount }) {
  if (!resend || !to) return; // silently skip if Resend not configured or no email
  const moneyFmt = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const rows = lines.map((l) => `<tr><td style="padding:6px 0;color:#475569;font-size:13px;">${l.label}</td><td style="padding:6px 0;text-align:right;font-weight:700;font-size:13px;color:#0f172a;">${l.value}</td></tr>`).join('');
  const html = `
    <!DOCTYPE html>
    <html>
    <body style="margin:0;padding:0;background:#f8fafc;font-family:Inter,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;padding:32px 0;">
        <tr><td align="center">
          <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.07);">
            <tr><td style="background:linear-gradient(135deg,#166534,#15803d);padding:28px 32px;">
              <p style="margin:0;color:#bbf7d0;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;">COOPTRACK e-Portal</p>
              <h1 style="margin:8px 0 0;color:#ffffff;font-size:20px;font-weight:800;">${heading}</h1>
            </td></tr>
            <tr><td style="padding:28px 32px;">
              <p style="margin:0 0 16px;color:#334155;font-size:14px;">Hello <strong>${name || 'Member'}</strong>,</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;border-bottom:1px solid #e2e8f0;margin:0 0 20px;">
                ${rows}
                ${amount ? `<tr><td style="padding:10px 0 6px;font-size:13px;font-weight:700;color:#166534;">Total</td><td style="padding:10px 0 6px;text-align:right;font-size:16px;font-weight:800;color:#166534;">${moneyFmt(amount)}</td></tr>` : ''}
              </table>
              <p style="margin:0 0 8px;color:#64748b;font-size:12px;">This is an automated confirmation from COOPTRACK. All transactions are timestamped and auditable by cooperative officers.</p>
              <p style="margin:0;color:#64748b;font-size:12px;">— Naujan Progressive Farmers Cooperative (NProFaCo)</p>
            </td></tr>
          </table>
        </td></tr>
      </table>
    </body>
    </html>`;
  try {
    await resend.emails.send({ from: EMAIL_FROM, to, subject, html });
  } catch (err) {
    // Non-fatal — log and continue
    console.error('[email] Failed to send transaction email:', err.message);
  }
}

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '100kb' }));

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

function validate(schema, payload) {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const error = new Error(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '));
    error.status = 400;
    throw error;
  }
  return parsed.data;
}

async function recordFailedPaymentAttempt(req, { memberId, category, action, paymentType, description, amount }) {
  const { error } = await service.from('transaction_logs').insert({
    member_id: memberId,
    actor_id: req.auth.user.id,
    category,
    action,
    description,
    amount: Number.isFinite(amount) ? amount : null,
    metadata: { payment_outcome: 'failed', payment_type: paymentType },
  });
  if (error) {
    console.error(`Could not record failed ${paymentType} payment attempt.`, error);
    const auditError = new Error('The payment attempt failed and could not be recorded. Contact an administrator before retrying.');
    auditError.status = 503;
    throw auditError;
  }
}

function requireOfficer(req, res, next) {
  if (!officerRoles.has(req.auth.profile.role)) return res.status(403).json({ error: 'Officer permissions are required for this action.' });
  next();
}

function requireAdmin(req, res, next) {
  if (req.auth.profile.role !== 'admin') return res.status(403).json({ error: 'Administrator permissions are required for this action.' });
  next();
}

function requireTreasurerOrAdmin(req, res, next) {
  const { role } = req.auth.profile;
  if (role !== 'treasurer' && role !== 'admin') return res.status(403).json({ error: 'Treasurer or Administrator permissions are required.' });
  next();
}

function requireSecretaryOrAdmin(req, res, next) {
  const { role } = req.auth.profile;
  if (role !== 'secretary' && role !== 'admin') return res.status(403).json({ error: 'Secretary or Administrator permissions are required.' });
  next();
}

async function getOrCreateProfile(user) {
  const { data: existingProfile, error: profileError } = await service
    .from('profiles')
    .select('id, role, member_id, must_change_password, full_name, email')
    .eq('id', user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (existingProfile) return existingProfile;

  let memberId = null;
  let memberName = '';
  if (user.email) {
    const { data: member, error: memberError } = await service
      .from('members')
      .select('id, full_name, auth_user_id')
      .eq('email', user.email.toLowerCase())
      .maybeSingle();
    if (memberError) throw memberError;
    if (member && (!member.auth_user_id || member.auth_user_id === user.id)) {
      memberId = member.id;
      memberName = member.full_name;
      if (!member.auth_user_id) {
        const { data: linkedMember, error: linkError } = await service
          .from('members')
          .update({ auth_user_id: user.id })
          .eq('id', member.id)
          .is('auth_user_id', null)
          .select('id')
          .maybeSingle();
        if (linkError) throw linkError;
        if (!linkedMember) {
          const { data: latestMember, error: latestMemberError } = await service
            .from('members')
            .select('auth_user_id')
            .eq('id', member.id)
            .single();
          if (latestMemberError) throw latestMemberError;
          if (latestMember.auth_user_id !== user.id) memberId = null;
        }
      }
    }
  }

  const { data: createdProfile, error: insertError } = await service
    .from('profiles')
    .insert({
      id: user.id,
      member_id: memberId,
      role: 'member',
      full_name: user.user_metadata?.full_name || memberName,
      email: user.email || '',
    })
    .select('id, role, member_id, must_change_password, full_name, email')
    .single();
  if (!insertError) return createdProfile;
  if (insertError.code !== '23505') throw insertError;

  const { data: concurrentlyCreatedProfile, error: reloadError } = await service
    .from('profiles')
    .select('id, role, member_id, must_change_password, full_name, email')
    .eq('id', user.id)
    .single();
  if (reloadError) throw reloadError;
  return concurrentlyCreatedProfile;
}

// ── Auth middleware ────────────────────────────────────────────────────────
app.use('/api', asyncRoute(async (req, res, next) => {
  const publicPaths = ['/health', '/announcements'];
  const isPublicPost = req.method === 'POST' && req.path === '/membership-applications';
  if (publicPaths.includes(req.path) || isPublicPost) return next();

  const authorization = req.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });

  const userClient = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userData, error: authError } = await userClient.auth.getUser(token);
  if (authError || !userData.user) return res.status(401).json({ error: 'Your session is invalid or has expired. Sign in again.' });

  const profile = await getOrCreateProfile(userData.user);
  req.auth = { user: userData.user, profile };
  const canFinishPasswordSetup = req.method === 'POST' && req.path === '/me/complete-password-setup';
  const canLoadDashboard = req.method === 'GET' && req.path === '/me/dashboard';
  if (profile.must_change_password && !canFinishPasswordSetup && !canLoadDashboard) {
    return res.status(403).json({ error: 'Set a new password before using the member portal.' });
  }
  next();
}));

// ── Public routes ──────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/membership-applications', asyncRoute(async (req, res) => {
  const input = validate(z.object({
    fullName: z.string().trim().min(2).max(160),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().max(30).optional().default(''),
    address: z.string().trim().min(2).max(250),
    farmDetails: z.string().trim().max(500).optional().default(''),
  }), req.body);
  const { data, error } = await service.rpc('submit_membership_application', {
    p_full_name: input.fullName, p_email: input.email, p_phone: input.phone,
    p_address: input.address, p_farm_details: input.farmDetails,
  });
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An application or membership record for this email is already on file.' });
    throw error;
  }
  res.status(201).json({ id: data, message: 'Your membership application was submitted for officer review.' });
}));

app.get('/api/announcements', asyncRoute(async (_req, res) => {
  const { data, error } = await service
    .from('announcements')
    .select('id, title, body, published_at')
    .eq('published', true)
    .order('published_at', { ascending: false })
    .limit(10);
  if (error) throw error;
  res.json({ announcements: data });
}));

// ── Member routes ──────────────────────────────────────────────────────────
app.get('/api/me/dashboard', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id) {
    return res.json({
      profile,
      member: null,
      summary: { shareCapital: 0, savings: 0, interest: 0, loanBalance: 0 },
      loans: [], transactions: [], savingsHistory: [],
      notice: 'Your account is not linked to an approved membership record yet. Contact the cooperative secretary.',
    });
  }
  const [memberResult, entriesResult, loansResult, logsResult] = await Promise.all([
    service.from('members').select('id, member_code, full_name, email, phone, address, farm_details, classification, membership_fee_paid').eq('id', profile.member_id).single(),
    service.from('account_entries').select('account_type, amount, created_at').eq('member_id', profile.member_id).order('created_at', { ascending: true }),
    service.from('loans').select('id, principal, term_days, purpose, interest, total_payable, amount_paid, status, created_at').eq('member_id', profile.member_id).order('created_at', { ascending: false }),
    service.from('transaction_logs').select('id, category, action, description, amount, created_at, actor_id').eq('member_id', profile.member_id).order('created_at', { ascending: false }).limit(100),
  ]);
  for (const r of [memberResult, entriesResult, loansResult, logsResult]) if (r.error) throw r.error;
  const entries = entriesResult.data;
  const loans = loansResult.data;
  const capital = sum(entries.filter((e) => e.account_type === 'share_capital'), 'amount');
  const savingsEntries = entries.filter((e) => e.account_type === 'savings');
  const savings = sum(savingsEntries, 'amount');
  const interest = savingsEntries.reduce((t, e) => {
    const days = Math.max(0, (Date.now() - new Date(e.created_at).getTime()) / 86400000);
    return t + Number(e.amount) * 0.04 * days / 365;
  }, 0);
  const loanBalance = loans.filter((l) => ['active_debt', 'partly_paid'].includes(l.status))
    .reduce((t, l) => t + Number(l.total_payable) - Number(l.amount_paid), 0);
  const actorIds = [...new Set(logsResult.data.map((l) => l.actor_id).filter(Boolean))];
  const actors = actorIds.length ? await service.from('profiles').select('id, full_name').in('id', actorIds) : { data: [] };
  if (actors.error) throw actors.error;
  const actorNames = new Map((actors.data || []).map((a) => [a.id, a.full_name]));
  res.json({
    profile, member: memberResult.data,
    summary: { shareCapital: capital, savings, interest, loanBalance },
    loans,
    transactions: logsResult.data.map((l) => ({ ...l, payment_status: getPaymentStatus(l.action), verified_by_name: actorNames.get(l.actor_id) || null })),
    savingsHistory: createSavingsHistory(entries),
  });
}));

app.post('/api/me/complete-password-setup', asyncRoute(async (req, res) => {
  if (!req.auth.profile.must_change_password) return res.status(409).json({ error: 'There is no required password change for this account.' });
  const { error } = await service.rpc('complete_initial_password_setup', { p_user_id: req.auth.user.id });
  if (error) throw error;
  res.json({ message: 'Password setup completed.' });
}));

app.patch('/api/me/profile', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') return res.status(403).json({ error: 'Only linked members can update member contact details.' });
  const input = validate(z.object({
    phone: z.string().trim().max(30).optional(),
    address: z.string().trim().max(250).optional(),
    farm_details: z.string().trim().max(500).optional(),
  }).strict(), req.body);
  const { error } = await service.rpc('update_member_contact', {
    p_member_id: profile.member_id, p_phone: input.phone ?? null,
    p_address: input.address ?? null, p_farm_details: input.farm_details ?? null,
    p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.json({ message: 'Member contact details updated.' });
}));

app.post('/api/loans', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') return res.status(403).json({ error: 'A linked member account is required to apply for a loan.' });
  const input = validate(z.object({
    principal: z.number().finite().min(1000).max(100000),
    termDays: z.number().int().refine((v) => [30, 60, 90, 120, 180].includes(v), 'Select a supported term.'),
    purpose: z.string().trim().min(3).max(250),
  }), req.body);
  const { data, error } = await service.rpc('create_loan_application', {
    p_member_id: profile.member_id, p_principal: input.principal,
    p_term_days: input.termDays, p_purpose: input.purpose, p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.status(201).json({ id: data, message: 'Loan application sent to cooperative officers for review.' });
  // Email confirmation
  sendTransactionEmail({
    to: req.auth.user.email,
    name: req.auth.profile.full_name,
    subject: 'Loan Application Received — NProFaCo COOPTRACK',
    heading: 'Loan Application Received',
    lines: [
      { label: 'Principal requested', value: `₱${input.principal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
      { label: 'Term', value: `${input.termDays} days` },
      { label: 'Purpose', value: input.purpose },
      { label: 'Status', value: 'Pending officer review' },
    ],
    amount: input.principal,
  });
}));

app.post('/api/deposit-notices', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') return res.status(403).json({ error: 'A linked member account is required to submit a deposit notice.' });
  try {
    const input = validate(z.object({
      accountType: z.enum(['savings', 'share_capital']),
      amount: z.number().finite().positive().max(1000000),
      note: z.string().trim().min(2).max(300),
    }), req.body);
    const { data, error } = await service.rpc('create_deposit_notice', {
      p_member_id: profile.member_id, p_account_type: input.accountType,
      p_amount: input.amount, p_note: input.note, p_actor_id: req.auth.user.id,
    });
    if (error) throw error;
    res.status(201).json({ id: data, message: 'Deposit notice recorded. No funds are posted until an officer verifies the in-person payment.' });
    sendTransactionEmail({
      to: req.auth.user.email,
      name: req.auth.profile.full_name,
      subject: 'Deposit Notice Submitted — NProFaCo COOPTRACK',
      heading: 'Deposit Notice Submitted',
      lines: [
        { label: 'Account', value: input.accountType === 'savings' ? 'Regular Savings' : 'Share Capital' },
        { label: 'Declared amount', value: `₱${input.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
        { label: 'Note', value: input.note },
        { label: 'Status', value: 'Pending in-person verification by officer' },
      ],
      amount: input.amount,
    });
  } catch (error) {
    await recordFailedPaymentAttempt(req, { memberId: profile.member_id, category: 'DEPOSIT', action: 'DEPOSIT_NOTICE_ATTEMPT_FAILED', paymentType: 'deposit_notice', description: 'Deposit notice submission failed; no funds were posted.', amount: req.body?.amount });
    throw error;
  }
}));

// ── Officer routes ─────────────────────────────────────────────────────────
app.get('/api/officer/overview', requireOfficer, asyncRoute(async (req, res) => {
  const [membersResult, appsResult, loansResult, noticesResult, logsResult, entriesResult, profilesResult] = await Promise.all([
    service.from('members').select('id, auth_user_id, member_code, full_name, email, phone, address, classification, membership_fee_paid').eq('archived', false).order('full_name'),
    service.from('membership_applications').select('id, full_name, email, phone, address, farm_details, created_at').eq('status', 'pending').order('created_at'),
    service.from('loans').select('id, member_id, principal, term_days, purpose, interest, total_payable, amount_paid, status, created_at').order('created_at', { ascending: false }),
    service.from('deposit_notices').select('id, member_id, account_type, amount, note, created_at').eq('status', 'pending').order('created_at'),
    service.from('transaction_logs').select('id, member_id, actor_id, category, action, description, amount, metadata, created_at').order('created_at', { ascending: false }).limit(500),
    service.from('account_entries').select('member_id, account_type, amount, created_at'),
    service.from('profiles').select('id, full_name'),
  ]);
  for (const r of [membersResult, appsResult, loansResult, noticesResult, logsResult, entriesResult, profilesResult]) if (r.error) throw r.error;
  const membersById = new Map(membersResult.data.map((m) => [m.id, m]));
  const profileNames = new Map(profilesResult.data.map((p) => [p.id, p.full_name]));
  const entriesByMember = groupBy(entriesResult.data, 'member_id');
  const members = membersResult.data.map((m) => {
    const entries = entriesByMember.get(m.id) || [];
    return { ...m, share_capital: sum(entries.filter((e) => e.account_type === 'share_capital'), 'amount'), savings: sum(entries.filter((e) => e.account_type === 'savings'), 'amount') };
  });
  const loans = loansResult.data.map((l) => ({ ...l, member_name: membersById.get(l.member_id)?.full_name || 'Unknown member' }));
  const depositNotices = noticesResult.data.map((n) => ({ ...n, member_name: membersById.get(n.member_id)?.full_name || 'Unknown member' }));
  const transactions = logsResult.data.map((e) => ({ ...e, payment_status: getPaymentStatus(e.action), member_name: membersById.get(e.member_id)?.full_name || e.metadata?.applicant_name || null, actor_name: profileNames.get(e.actor_id) || e.metadata?.applicant_email || null }));
  const activeLoans = loans.filter((l) => ['active_debt', 'partly_paid'].includes(l.status));
  const summary = {
    memberCount: members.length,
    shareCapital: members.reduce((t, m) => t + m.share_capital, 0),
    savings: members.reduce((t, m) => t + m.savings, 0),
    loanBalance: activeLoans.reduce((t, l) => t + Number(l.total_payable) - Number(l.amount_paid), 0),
    expectedInterest: activeLoans.reduce((t, l) => t + Number(l.interest), 0),
  };
  res.json({ profile: req.auth.profile, summary, members, applications: appsResult.data, loans, depositNotices, transactions, report: { summary, members: members.map((m) => ({ ...m, loan_balance: loans.filter((l) => l.member_id === m.id && ['active_debt', 'partly_paid'].includes(l.status)).reduce((t, l) => t + Number(l.total_payable) - Number(l.amount_paid), 0) })) } });
}));

app.post('/api/officer/memberships/:applicationId/approve', requireOfficer, asyncRoute(async (req, res) => {
  const input = validate(z.object({ classification: z.enum(['regular', 'contributing_farmer']) }), req.body);
  const { data, error } = await service.rpc('approve_membership_application', { p_application_id: req.params.applicationId, p_classification: input.classification, p_actor_id: req.auth.user.id });
  if (error) throw error;
  res.json({ id: data, message: 'Membership approved and a member number assigned.' });
}));

app.post('/api/officer/members/:memberId/membership-fee', requireOfficer, asyncRoute(async (req, res) => {
  let memberId = null;
  try {
    const { data: member, error: memberError } = await service.from('members').select('id').eq('id', req.params.memberId).maybeSingle();
    if (memberError) throw memberError;
    memberId = member?.id || null;
    const input = validate(z.object({ amount: z.number().finite().positive().max(100000), reference: z.string().trim().min(2).max(120) }), req.body);
    const { data, error } = await service.rpc('verify_membership_fee', { p_member_id: req.params.memberId, p_amount: input.amount, p_reference: input.reference, p_actor_id: req.auth.user.id });
    if (error) throw error;
    res.json({ id: data, message: 'Membership fee verified and audit logged.' });
  } catch (error) {
    await recordFailedPaymentAttempt(req, { memberId, category: 'MEMBERSHIP', action: 'MEMBERSHIP_FEE_ATTEMPT_FAILED', paymentType: 'membership_fee', description: 'Membership fee payment attempt failed; no fee was posted.', amount: req.body?.amount });
    throw error;
  }
}));

app.post('/api/officer/members/:memberId/credentials', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service.from('members').select('id, auth_user_id, full_name, email, membership_fee_paid').eq('id', req.params.memberId).single();
  if (memberError) { if (memberError.code === 'PGRST116') return res.status(404).json({ error: 'Member record not found.' }); throw memberError; }
  if (!member.membership_fee_paid) return res.status(409).json({ error: 'Verify the membership fee before creating login credentials.' });
  if (!member.email) return res.status(409).json({ error: 'Add a verified email address to the member record before creating login credentials.' });
  if (member.auth_user_id) return res.status(409).json({ error: 'This member already has a linked login account.' });
  const temporaryPassword = `${randomBytes(32).toString('base64url')}A9!`;
  const { data: authData, error: authError } = await service.auth.admin.createUser({ email: member.email, password: temporaryPassword, email_confirm: true, user_metadata: { full_name: member.full_name } });
  if (authError) { if (authError.code === 'email_exists' || authError.code === 'user_already_exists') return res.status(409).json({ error: 'A Supabase login already exists for this email.' }); throw authError; }
  const createdUser = authData.user;
  const removeCreatedUser = async (reason) => { const { error: deleteError } = await service.auth.admin.deleteUser(createdUser.id); if (deleteError) throw new Error('Account rollback failed. Contact the system administrator.'); throw reason; };
  let profile; try { profile = await getOrCreateProfile(createdUser); } catch (error) { await removeCreatedUser(error); }
  if (profile.role !== 'member' || profile.member_id !== member.id) { const conflict = new Error('The new login could not be safely linked to this member record.'); conflict.status = 409; await removeCreatedUser(conflict); }
  const { error: setupError } = await service.from('profiles').update({ must_change_password: true }).eq('id', createdUser.id);
  if (setupError) await removeCreatedUser(setupError);
  const { error: logError } = await service.from('transaction_logs').insert({ member_id: member.id, actor_id: req.auth.user.id, category: 'MEMBERSHIP', action: 'MEMBER_LOGIN_CREATED', description: 'Administrator created a member login after membership fee verification.', metadata: { auth_user_id: createdUser.id, email: member.email } });
  if (logError) await removeCreatedUser(logError);
  res.status(201).json({ email: member.email, temporaryPassword, message: 'Member login created. Copy the temporary password now; it will not be shown again.' });
}));

app.post('/api/officer/members/:memberId/credentials/reset', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service.from('members').select('id, auth_user_id, full_name, email, membership_fee_paid').eq('id', req.params.memberId).single();
  if (memberError) { if (memberError.code === 'PGRST116') return res.status(404).json({ error: 'Member record not found.' }); throw memberError; }
  if (!member.membership_fee_paid) return res.status(409).json({ error: 'Verify the membership fee before resetting login credentials.' });
  if (!member.auth_user_id) return res.status(409).json({ error: 'This member does not have a linked login account yet.' });
  if (!member.email) return res.status(409).json({ error: 'Add a verified email address to the member record before resetting login credentials.' });
  const { data: profile, error: profileError } = await service.from('profiles').select('id, member_id, role, must_change_password').eq('id', member.auth_user_id).maybeSingle();
  if (profileError) throw profileError;
  if (!profile || profile.role !== 'member' || profile.member_id !== member.id) return res.status(409).json({ error: 'The login account is not safely linked to this member record.' });
  const { data: authData, error: authLookupError } = await service.auth.admin.getUserById(member.auth_user_id);
  if (authLookupError) throw authLookupError;
  if (!authData.user || authData.user.email?.toLowerCase() !== member.email.toLowerCase()) return res.status(409).json({ error: 'The login email does not match the member record.' });
  const temporaryPassword = `${randomBytes(32).toString('base64url')}A9!`;
  const { data: updatedProfile, error: setupError } = await service.from('profiles').update({ must_change_password: true }).eq('id', member.auth_user_id).select('id').maybeSingle();
  if (setupError) throw setupError;
  if (!updatedProfile) return res.status(409).json({ error: 'The linked member profile could not be updated. No password was changed.' });
  const { error: passwordError } = await service.auth.admin.updateUserById(member.auth_user_id, { password: temporaryPassword });
  if (passwordError) { const resetFailure = new Error('Supabase could not update this member password. No new temporary password was issued.'); resetFailure.status = 502; throw resetFailure; }
  const { error: logError } = await service.from('transaction_logs').insert({ member_id: member.id, actor_id: req.auth.user.id, category: 'MEMBERSHIP', action: 'MEMBER_TEMP_PASSWORD_REISSUED', description: 'Administrator reset the member password.', metadata: { auth_user_id: member.auth_user_id, email: member.email } });
  if (logError) console.error('Password was reset, but the audit event could not be recorded.', logError);
  res.json({ email: member.email, temporaryPassword, warning: logError ? 'Password was reset, but the audit log could not be saved.' : null, message: 'Temporary password reset. The member must choose a new password at next sign-in.' });
}));

app.post('/api/officer/deposits/:noticeId/verify', requireOfficer, asyncRoute(async (req, res) => {
  let memberId = null;
  try {
    const { data: notice, error: noticeError } = await service.from('deposit_notices').select('member_id').eq('id', req.params.noticeId).maybeSingle();
    if (noticeError) throw noticeError;
    memberId = notice?.member_id || null;
    const input = validate(z.object({ reference: z.string().trim().min(2).max(120) }), req.body);
    const { data, error } = await service.rpc('verify_deposit_notice', { p_notice_id: req.params.noticeId, p_reference: input.reference, p_actor_id: req.auth.user.id });
    if (error) throw error;
    res.json({ id: data, message: 'Deposit posted to the member ledger.' });
    // Notify the member
    const { data: noticeData } = await service.from('deposit_notices')
      .select('member_id, account_type, amount, members(full_name, email)')
      .eq('id', req.params.noticeId).maybeSingle();
    if (noticeData?.members?.email) {
      sendTransactionEmail({
        to: noticeData.members.email,
        name: noticeData.members.full_name,
        subject: 'Deposit Verified & Posted — NProFaCo COOPTRACK',
        heading: 'Deposit Verified',
        lines: [
          { label: 'Account', value: noticeData.account_type === 'savings' ? 'Regular Savings' : 'Share Capital' },
          { label: 'Amount posted', value: `₱${Number(noticeData.amount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
          { label: 'Status', value: 'Credited to your account ledger' },
        ],
        amount: noticeData.amount,
      });
    }
  } catch (error) {
    await recordFailedPaymentAttempt(req, { memberId, category: 'DEPOSIT', action: 'DEPOSIT_VERIFICATION_ATTEMPT_FAILED', paymentType: 'deposit_verification', description: 'Cash deposit verification failed; no ledger posting was confirmed.', amount: req.body?.amount });
    throw error;
  }
}));

app.post('/api/officer/loans/:loanId/review', requireOfficer, asyncRoute(async (req, res) => {
  const input = validate(z.object({ approved: z.boolean(), reason: z.string().trim().max(300).nullable().optional() }), req.body);
  const { data, error } = await service.rpc('review_loan_application', { p_loan_id: req.params.loanId, p_approved: input.approved, p_reason: input.reason || null, p_actor_id: req.auth.user.id });
  if (error) throw error;
  res.json({ id: data, message: input.approved ? 'Loan approved.' : 'Loan rejected.' });
  // Notify the borrower
  const { data: loanData } = await service.from('loans')
    .select('principal, purpose, member_id, members(full_name, email)')
    .eq('id', req.params.loanId).maybeSingle();
  if (loanData?.members?.email) {
    sendTransactionEmail({
      to: loanData.members.email,
      name: loanData.members.full_name,
      subject: input.approved
        ? 'Loan Approved — NProFaCo COOPTRACK'
        : 'Loan Application Update — NProFaCo COOPTRACK',
      heading: input.approved ? 'Your Loan Has Been Approved' : 'Loan Application Not Approved',
      lines: [
        { label: 'Purpose', value: loanData.purpose },
        { label: 'Principal', value: `₱${Number(loanData.principal).toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
        { label: 'Decision', value: input.approved ? 'Approved — disbursement is handled in person' : 'Not approved' },
        ...(input.reason ? [{ label: 'Note', value: input.reason }] : []),
      ],
      amount: input.approved ? loanData.principal : null,
    });
  }
}));

app.post('/api/officer/loans/:loanId/payments', requireOfficer, asyncRoute(async (req, res) => {
  let memberId = null;
  try {
    const { data: loan, error: loanError } = await service.from('loans').select('member_id').eq('id', req.params.loanId).maybeSingle();
    if (loanError) throw loanError;
    memberId = loan?.member_id || null;
    const input = validate(z.object({ amount: z.number().finite().positive().max(1000000), reference: z.string().trim().min(2).max(120) }), req.body);
    const { data, error } = await service.rpc('record_loan_payment', { p_loan_id: req.params.loanId, p_amount: input.amount, p_reference: input.reference, p_actor_id: req.auth.user.id });
    if (error) throw error;
    res.json({ id: data, message: 'Repayment recorded and loan status recalculated.' });
  } catch (error) {
    await recordFailedPaymentAttempt(req, { memberId, category: 'PAYMENT', action: 'LOAN_REPAYMENT_ATTEMPT_FAILED', paymentType: 'loan_repayment', description: 'Loan repayment attempt failed; no repayment was posted.', amount: req.body?.amount });
    throw error;
  }
}));

// ── Member savings: direct deposit ────────────────────────────────────────
app.post('/api/me/savings/deposit', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') {
    return res.status(403).json({ error: 'A linked member account is required.' });
  }
  const input = validate(z.object({
    amount: z.number().finite().positive().max(1_000_000),
    note: z.string().trim().min(2).max(300),
  }), req.body);

  const { data: entryId, error } = await service.rpc('member_add_savings', {
    p_member_id: profile.member_id,
    p_amount: input.amount,
    p_note: input.note,
    p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.status(201).json({ id: entryId, message: `₱${input.amount.toLocaleString()} added to your savings balance.` });
  sendTransactionEmail({
    to: req.auth.user.email,
    name: req.auth.profile.full_name,
    subject: 'Savings Deposit Confirmed — NProFaCo COOPTRACK',
    heading: 'Savings Deposit Successful',
    lines: [
      { label: 'Amount added', value: `₱${input.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
      { label: 'Note', value: input.note },
      { label: 'Status', value: 'Posted to your savings balance' },
    ],
    amount: input.amount,
  });
}));

// ── Member savings: withdraw ───────────────────────────────────────────────
app.post('/api/me/savings/withdraw', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') {
    return res.status(403).json({ error: 'A linked member account is required.' });
  }
  const input = validate(z.object({
    amount: z.number().finite().positive().max(1_000_000),
    reason: z.string().trim().min(2).max(300),
  }), req.body);

  const { data: logId, error } = await service.rpc('member_withdraw_savings', {
    p_member_id: profile.member_id,
    p_amount: input.amount,
    p_reason: input.reason,
    p_actor_id: req.auth.user.id,
  });
  if (error) {
    if (error.message?.includes('Insufficient')) return res.status(400).json({ error: error.message });
    throw error;
  }
  res.status(201).json({ id: logId, message: `₱${input.amount.toLocaleString()} withdrawn from your savings.` });
}));

// ── Member savings: pay loan ───────────────────────────────────────────────
app.post('/api/me/savings/pay-loan', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id || profile.role !== 'member') {
    return res.status(403).json({ error: 'A linked member account is required.' });
  }
  const input = validate(z.object({
    loanId: z.string().uuid(),
    amount: z.number().finite().positive().max(1_000_000),
  }), req.body);

  // Verify loan belongs to this member
  const { data: loan, error: loanError } = await service
    .from('loans').select('id, member_id, status').eq('id', input.loanId).maybeSingle();
  if (loanError) throw loanError;
  if (!loan) return res.status(404).json({ error: 'Loan not found.' });
  if (loan.member_id !== profile.member_id) return res.status(403).json({ error: 'This loan does not belong to your account.' });
  if (!['active_debt', 'partly_paid'].includes(loan.status)) {
    return res.status(400).json({ error: 'This loan is not accepting repayments.' });
  }

  const { data: result, error } = await service.rpc('member_pay_loan_from_savings', {
    p_member_id: profile.member_id,
    p_loan_id: input.loanId,
    p_amount: input.amount,
    p_actor_id: req.auth.user.id,
  });
  if (error) {
    if (error.message?.includes('Insufficient') || error.message?.includes('exceed')) {
      return res.status(400).json({ error: error.message });
    }
    throw error;
  }
  res.status(201).json({ id: result, message: `₱${input.amount.toLocaleString()} paid toward your loan from savings.` });
  sendTransactionEmail({
    to: req.auth.user.email,
    name: req.auth.profile.full_name,
    subject: 'Loan Payment from Savings — NProFaCo COOPTRACK',
    heading: 'Loan Payment Processed',
    lines: [
      { label: 'Amount paid', value: `₱${input.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` },
      { label: 'Source', value: 'Member savings balance' },
      { label: 'Status', value: 'Payment posted to loan ledger' },
    ],
    amount: input.amount,
  });
}));

// ── Admin: get archived members ────────────────────────────────────────────
app.get('/api/officer/members/archived', requireAdmin, asyncRoute(async (_req, res) => {
  const { data, error } = await service
    .from('members')
    .select('id, member_code, full_name, email, phone, address, classification, archived_at')
    .eq('archived', true)
    .order('archived_at', { ascending: false });
  if (error) throw error;
  res.json({ members: data || [] });
}));

// ── Admin: archive a member ────────────────────────────────────────────────
app.post('/api/officer/members/:memberId/archive', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service
    .from('members').select('id, full_name, auth_user_id').eq('id', req.params.memberId).maybeSingle();
  if (memberError) throw memberError;
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  if (member.auth_user_id) {
    const { error: banError } = await service.auth.admin.updateUserById(member.auth_user_id, { ban_duration: '876600h' });
    if (banError) console.error('Could not ban archived user auth account:', banError.message);
  }

  const { error } = await service
    .from('members')
    .update({ archived: true, archived_at: new Date().toISOString() })
    .eq('id', req.params.memberId);
  if (error) throw error;

  await service.from('transaction_logs').insert({
    member_id: req.params.memberId,
    actor_id: req.auth.user.id,
    category: 'MEMBERSHIP',
    action: 'MEMBER_ARCHIVED',
    description: 'Member archived by administrator. Login access revoked.',
    metadata: { archived_by: req.auth.user.id },
  });

  res.json({ message: `${member.full_name} has been archived and their login access revoked.` });
}));

// ── Admin: restore an archived member ─────────────────────────────────────
app.post('/api/officer/members/:memberId/restore', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service
    .from('members').select('id, full_name, auth_user_id, archived').eq('id', req.params.memberId).maybeSingle();
  if (memberError) throw memberError;
  if (!member) return res.status(404).json({ error: 'Member not found.' });
  if (!member.archived) return res.status(409).json({ error: 'Member is not archived.' });

  if (member.auth_user_id) {
    const { error: unbanError } = await service.auth.admin.updateUserById(member.auth_user_id, { ban_duration: 'none' });
    if (unbanError) console.error('Could not unban restored user auth account:', unbanError.message);
  }

  const { error } = await service
    .from('members')
    .update({ archived: false, archived_at: null })
    .eq('id', req.params.memberId);
  if (error) throw error;

  await service.from('transaction_logs').insert({
    member_id: req.params.memberId,
    actor_id: req.auth.user.id,
    category: 'MEMBERSHIP',
    action: 'MEMBER_RESTORED',
    description: 'Member restored from archive by administrator. Login access reinstated.',
    metadata: { restored_by: req.auth.user.id },
  });

  res.json({ message: `${member.full_name} has been restored to the active member register.` });
}));

// ── Admin: edit member info ────────────────────────────────────────────────
app.patch('/api/officer/members/:memberId/info', requireAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({
    full_name:      z.string().trim().min(2).max(160),
    email:          z.string().trim().email().max(254),
    phone:          z.string().trim().max(30).optional().default(''),
    address:        z.string().trim().max(250).optional().default(''),
    farm_details:   z.string().trim().max(500).optional().default(''),
    classification: z.enum(['regular', 'contributing_farmer']),
  }), req.body);

  const { data: existing, error: lookupError } = await service
    .from('members').select('id, full_name, email').eq('id', req.params.memberId).maybeSingle();
  if (lookupError) throw lookupError;
  if (!existing) return res.status(404).json({ error: 'Member not found.' });

  const { error } = await service
    .from('members')
    .update({
      full_name:      input.full_name,
      email:          input.email.toLowerCase(),
      phone:          input.phone,
      address:        input.address,
      farm_details:   input.farm_details,
      classification: input.classification,
    })
    .eq('id', req.params.memberId);
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'That email address is already in use by another member.' });
    throw error;
  }

  await service.from('transaction_logs').insert({
    member_id: req.params.memberId,
    actor_id: req.auth.user.id,
    category: 'MEMBERSHIP',
    action: 'MEMBER_INFO_UPDATED',
    description: `Administrator updated member information for ${existing.full_name}.`,
    metadata: { previous_name: existing.full_name, previous_email: existing.email },
  });

  res.json({ message: 'Member information updated.' });
}));

app.post('/api/officer/savings/direct', requireTreasurerOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({ memberId: z.string().uuid(), amount: z.number().finite().positive().max(1_000_000), reference: z.string().trim().min(2).max(120) }), req.body);
  const { data: member, error: memberError } = await service.from('members').select('id').eq('id', input.memberId).maybeSingle();
  if (memberError) throw memberError;
  if (!member) return res.status(404).json({ error: 'Member not found.' });
  const { data: entryId, error } = await service.rpc('treasurer_post_savings', { p_member_id: input.memberId, p_amount: input.amount, p_reference: input.reference, p_actor_id: req.auth.user.id });
  if (error) throw error;
  res.status(201).json({ id: entryId, message: 'Savings deposit posted to member ledger.' });
}));

app.get('/api/officer/honorarium', requireTreasurerOrAdmin, asyncRoute(async (_req, res) => {
  const { data, error } = await service.from('bod_honorarium').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ records: data || [] });
}));

app.post('/api/officer/honorarium', requireTreasurerOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({ recipient: z.string().trim().min(1).max(160), role: z.string().trim().max(80).optional().default(''), amount: z.number().finite().positive().max(1_000_000), type: z.enum(['honorarium', 'expense', 'allowance', 'other']), description: z.string().trim().max(500).optional().default(''), period: z.string().trim().max(80).optional().default('') }), req.body);
  const { data, error } = await service.from('bod_honorarium').insert({ ...input, recorded_by: req.auth.user.id }).select('id').single();
  if (error) throw error;
  res.status(201).json({ id: data.id, message: 'Honorarium/expense recorded.' });
}));

// ── Secretary routes ───────────────────────────────────────────────────────
app.get('/api/officer/announcements', requireOfficer, asyncRoute(async (_req, res) => {
  const { data, error } = await service.from('announcements').select('id, title, body, published, published_at, created_at').order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ announcements: data || [] });
}));

app.post('/api/officer/announcements', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({ title: z.string().trim().min(1).max(300), body: z.string().trim().min(1).max(5000), published: z.boolean().optional().default(false) }), req.body);
  const now = new Date().toISOString();
  const { data, error } = await service.from('announcements').insert({ title: input.title, body: input.body, published: input.published, published_at: input.published ? now : null }).select('id').single();
  if (error) throw error;
  res.status(201).json({ id: data.id, message: 'Announcement created.' });
}));

app.patch('/api/officer/announcements/:id', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({ published: z.boolean().optional(), title: z.string().trim().min(1).max(300).optional(), body: z.string().trim().min(1).max(5000).optional() }), req.body);
  const update = { ...input };
  if (input.published === true) update.published_at = new Date().toISOString();
  if (input.published === false) update.published_at = null;
  const { error } = await service.from('announcements').update(update).eq('id', req.params.id);
  if (error) throw error;
  res.json({ message: 'Announcement updated.' });
}));

app.delete('/api/officer/announcements/:id', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const { error } = await service.from('announcements').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ message: 'Announcement deleted.' });
}));

// ── Papers / file repository ───────────────────────────────────────────────
const multer = multerPkg;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/plain'];
    cb(null, allowed.includes(file.mimetype));
  },
});

app.get('/api/officer/papers', requireOfficer, asyncRoute(async (_req, res) => {
  const { data, error } = await service.from('cooperative_papers').select('id, original_name, mime_type, size, category, description, storage_path, created_at, uploaded_by').order('created_at', { ascending: false });
  if (error) throw error;
  const files = await Promise.all((data || []).map(async (file) => {
    if (!file.storage_path) return { ...file, url: null };
    const { data: urlData, error: urlError } = await service.storage.from('coop-papers').createSignedUrl(file.storage_path, 3600);
    return { ...file, url: urlError ? null : urlData?.signedUrl };
  }));
  res.json({ files });
}));

app.post('/api/officer/papers', requireSecretaryOrAdmin, upload.single('file'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file received.' });
  const category = req.body.category || 'general';
  const ext = req.file.originalname.split('.').pop() || 'bin';
  const storagePath = `${category}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error: uploadError } = await service.storage.from('coop-papers').upload(storagePath, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
  if (uploadError) throw uploadError;
  const { data, error } = await service.from('cooperative_papers').insert({ original_name: req.file.originalname, mime_type: req.file.mimetype, size: req.file.size, category, description: req.body.description || '', storage_path: storagePath, uploaded_by: req.auth.user.id }).select('id').single();
  if (error) { await service.storage.from('coop-papers').remove([storagePath]); throw error; }
  res.status(201).json({ id: data.id, message: 'File uploaded.' });
}));

app.delete('/api/officer/papers/:id', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const { data: file, error: fetchError } = await service.from('cooperative_papers').select('id, storage_path').eq('id', req.params.id).maybeSingle();
  if (fetchError) throw fetchError;
  if (!file) return res.status(404).json({ error: 'File not found.' });
  if (file.storage_path) await service.storage.from('coop-papers').remove([file.storage_path]);
  const { error } = await service.from('cooperative_papers').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ message: 'File deleted.' });
}));

// ── Catch-all & error handler ──────────────────────────────────────────────
app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

app.use((error, _req, res, _next) => {
  const missingDb = ['42501', '42703', 'PGRST202', 'PGRST204'].includes(error.code);
  const status = missingDb ? 503 : Number(error.status) || 500;
  if (status >= 500) console.error(error);
  const message = missingDb
    ? 'Supabase is missing required schema or permissions. Run the migration SQL in the Supabase SQL Editor, then retry.'
    : status >= 500
      ? 'The request could not be completed. Check server logs for details.'
      : error.message;
  res.status(status).json({ error: message });
});

// ── Helpers ────────────────────────────────────────────────────────────────
function sum(rows, field) {
  return rows.reduce((t, r) => t + Number(r[field] || 0), 0);
}

function getPaymentStatus(action) {
  if (['MEMBERSHIP_FEE_VERIFIED', 'DEPOSIT_VERIFIED', 'LOAN_REPAYMENT_POSTED'].includes(action)) return 'Successful';
  if (['MEMBERSHIP_FEE_ATTEMPT_FAILED', 'DEPOSIT_NOTICE_ATTEMPT_FAILED', 'DEPOSIT_VERIFICATION_ATTEMPT_FAILED', 'LOAN_REPAYMENT_ATTEMPT_FAILED'].includes(action)) return 'Failed';
  if (action === 'DEPOSIT_NOTICE_SUBMITTED') return 'Notice only';
  return null;
}

function groupBy(rows, key) {
  return rows.reduce((groups, row) => {
    const values = groups.get(row[key]) || [];
    values.push(row);
    groups.set(row[key], values);
    return groups;
  }, new Map());
}

function createSavingsHistory(entries) {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    const nextMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
    const visible = entries.filter((e) => new Date(e.created_at) < nextMonth);
    return {
      month: monthStart.toLocaleDateString('en', { month: 'short' }),
      savings: sum(visible.filter((e) => e.account_type === 'savings'), 'amount'),
      capital: sum(visible.filter((e) => e.account_type === 'share_capital'), 'amount'),
    };
  });
}

export default app;
