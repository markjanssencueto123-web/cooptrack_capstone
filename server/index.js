import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import multerPkg from 'multer';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';

const required = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required server environment values: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT || 3001);
const service = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const officerRoles = new Set(['treasurer', 'secretary', 'chairperson', 'admin']);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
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

app.use('/api', asyncRoute(async (req, res, next) => {
  if (req.path === '/health' || (req.method === 'POST' && req.path === '/membership-applications') || req.path === '/announcements') return next();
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
    p_full_name: input.fullName,
    p_email: input.email,
    p_phone: input.phone,
    p_address: input.address,
    p_farm_details: input.farmDetails,
  });
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An application or membership record for this email is already on file.' });
    throw error;
  }
  res.status(201).json({ id: data, message: 'Your membership application was submitted for officer review.' });
}));

app.get('/api/announcements', asyncRoute(async (_req, res) => {
  const { data, error } = await service.from('announcements').select('id, title, body, published_at').eq('published', true).order('published_at', { ascending: false }).limit(10);
  if (error) throw error;
  res.json({ announcements: data });
}));

app.get('/api/me/dashboard', asyncRoute(async (req, res) => {
  const profile = req.auth.profile;
  if (!profile.member_id) {
    return res.json({
      profile,
      member: null,
      summary: { shareCapital: 0, savings: 0, interest: 0, loanBalance: 0 },
      loans: [],
      transactions: [],
      savingsHistory: [],
      notice: 'Your account is not linked to an approved membership record yet. Contact the cooperative secretary.',
    });
  }
  const [memberResult, entriesResult, loansResult, logsResult] = await Promise.all([
    service.from('members').select('id, member_code, full_name, email, phone, address, farm_details, classification, membership_fee_paid').eq('id', profile.member_id).single(),
    service.from('account_entries').select('account_type, amount, created_at').eq('member_id', profile.member_id).order('created_at', { ascending: true }),
    service.from('loans').select('id, principal, term_days, purpose, interest, total_payable, amount_paid, status, created_at').eq('member_id', profile.member_id).order('created_at', { ascending: false }),
    service.from('transaction_logs').select('id, category, action, description, amount, created_at, actor_id').eq('member_id', profile.member_id).order('created_at', { ascending: false }).limit(100),
  ]);
  for (const result of [memberResult, entriesResult, loansResult, logsResult]) if (result.error) throw result.error;
  const member = memberResult.data;
  const entries = entriesResult.data;
  const loans = loansResult.data;
  const capital = sum(entries.filter((entry) => entry.account_type === 'share_capital'), 'amount');
  const savingsEntries = entries.filter((entry) => entry.account_type === 'savings');
  const savings = sum(savingsEntries, 'amount');
  const interest = savingsEntries.reduce((total, entry) => {
    const days = Math.max(0, (Date.now() - new Date(entry.created_at).getTime()) / 86400000);
    return total + Number(entry.amount) * 0.04 * days / 365;
  }, 0);
  const loanBalance = loans.filter((loan) => ['active_debt', 'partly_paid'].includes(loan.status))
    .reduce((total, loan) => total + Number(loan.total_payable) - Number(loan.amount_paid), 0);
  const actorIds = [...new Set(logsResult.data.map((log) => log.actor_id).filter(Boolean))];
  const actors = actorIds.length ? await service.from('profiles').select('id, full_name').in('id', actorIds) : { data: [] };
  if (actors.error) throw actors.error;
  const actorNames = new Map((actors.data || []).map((actor) => [actor.id, actor.full_name]));
  res.json({
    profile,
    member,
    summary: { shareCapital: capital, savings, interest, loanBalance },
    loans,
    transactions: logsResult.data.map((log) => ({
      ...log,
      payment_status: getPaymentStatus(log.action),
      verified_by_name: actorNames.get(log.actor_id) || null,
    })),
    savingsHistory: createSavingsHistory(entries),
  });
}));

app.post('/api/me/complete-password-setup', asyncRoute(async (req, res) => {
  if (!req.auth.profile.must_change_password) {
    return res.status(409).json({ error: 'There is no required password change for this account.' });
  }
  const { error } = await service.rpc('complete_initial_password_setup', {
    p_user_id: req.auth.user.id,
  });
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
    p_member_id: profile.member_id,
    p_phone: input.phone ?? null,
    p_address: input.address ?? null,
    p_farm_details: input.farm_details ?? null,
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
    termDays: z.number().int().refine((value) => [30, 60, 90, 120, 180].includes(value), 'Select a supported term.'),
    purpose: z.string().trim().min(3).max(250),
  }), req.body);
  const { data, error } = await service.rpc('create_loan_application', {
    p_member_id: profile.member_id, p_principal: input.principal, p_term_days: input.termDays,
    p_purpose: input.purpose, p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.status(201).json({ id: data, message: 'Loan application sent to cooperative officers for review.' });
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
  } catch (error) {
    await recordFailedPaymentAttempt(req, {
      memberId: profile.member_id,
      category: 'DEPOSIT',
      action: 'DEPOSIT_NOTICE_ATTEMPT_FAILED',
      paymentType: 'deposit_notice',
      description: 'Deposit notice submission failed; no funds were posted.',
      amount: req.body && req.body.amount,
    });
    throw error;
  }
}));

app.get('/api/officer/overview', requireOfficer, asyncRoute(async (req, res) => {
  const [membersResult, appsResult, loansResult, noticesResult, logsResult, entriesResult, profilesResult] = await Promise.all([
    service.from('members').select('id, auth_user_id, member_code, full_name, email, phone, address, classification, membership_fee_paid').order('full_name'),
    service.from('membership_applications').select('id, full_name, email, phone, address, farm_details, created_at').eq('status', 'pending').order('created_at'),
    service.from('loans').select('id, member_id, principal, term_days, purpose, interest, total_payable, amount_paid, status, created_at').order('created_at', { ascending: false }),
    service.from('deposit_notices').select('id, member_id, account_type, amount, note, created_at').eq('status', 'pending').order('created_at'),
    service.from('transaction_logs').select('id, member_id, actor_id, category, action, description, amount, metadata, created_at').order('created_at', { ascending: false }).limit(500),
    service.from('account_entries').select('member_id, account_type, amount, created_at'),
    service.from('profiles').select('id, full_name'),
  ]);
  for (const result of [membersResult, appsResult, loansResult, noticesResult, logsResult, entriesResult, profilesResult]) if (result.error) throw result.error;
  const membersById = new Map(membersResult.data.map((member) => [member.id, member]));
  const profileNames = new Map(profilesResult.data.map((profile) => [profile.id, profile.full_name]));
  const entriesByMember = groupBy(entriesResult.data, 'member_id');
  const members = membersResult.data.map((member) => {
    const entries = entriesByMember.get(member.id) || [];
    return {
      ...member,
      share_capital: sum(entries.filter((entry) => entry.account_type === 'share_capital'), 'amount'),
      savings: sum(entries.filter((entry) => entry.account_type === 'savings'), 'amount'),
    };
  });
  const loans = loansResult.data.map((loan) => ({ ...loan, member_name: membersById.get(loan.member_id)?.full_name || 'Unknown member' }));
  const depositNotices = noticesResult.data.map((notice) => ({ ...notice, member_name: membersById.get(notice.member_id)?.full_name || 'Unknown member' }));
  const transactions = logsResult.data.map((entry) => ({
    ...entry,
    payment_status: getPaymentStatus(entry.action),
    member_name: membersById.get(entry.member_id)?.full_name || entry.metadata?.applicant_name || null,
    actor_name: profileNames.get(entry.actor_id) || entry.metadata?.applicant_email || null,
  }));
  const activeLoans = loans.filter((loan) => ['active_debt', 'partly_paid'].includes(loan.status));
  const summary = {
    memberCount: members.length,
    shareCapital: members.reduce((total, member) => total + member.share_capital, 0),
    savings: members.reduce((total, member) => total + member.savings, 0),
    loanBalance: activeLoans.reduce((total, loan) => total + Number(loan.total_payable) - Number(loan.amount_paid), 0),
    expectedInterest: activeLoans.reduce((total, loan) => total + Number(loan.interest), 0),
  };
  const report = {
    summary,
    members: members.map((member) => ({
      ...member,
      loan_balance: loans.filter((loan) => loan.member_id === member.id && ['active_debt', 'partly_paid'].includes(loan.status))
        .reduce((total, loan) => total + Number(loan.total_payable) - Number(loan.amount_paid), 0),
    })),
  };
  res.json({ profile: req.auth.profile, summary, members, applications: appsResult.data, loans, depositNotices, transactions, report });
}));

app.post('/api/officer/memberships/:applicationId/approve', requireOfficer, asyncRoute(async (req, res) => {
  const input = validate(z.object({ classification: z.enum(['regular', 'contributing_farmer']) }), req.body);
  const { data, error } = await service.rpc('approve_membership_application', {
    p_application_id: req.params.applicationId, p_classification: input.classification, p_actor_id: req.auth.user.id,
  });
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
    const { data, error } = await service.rpc('verify_membership_fee', {
      p_member_id: req.params.memberId, p_amount: input.amount, p_reference: input.reference, p_actor_id: req.auth.user.id,
    });
    if (error) throw error;
    res.json({ id: data, message: 'Membership fee verified and audit logged.' });
  } catch (error) {
    await recordFailedPaymentAttempt(req, {
      memberId,
      category: 'MEMBERSHIP',
      action: 'MEMBERSHIP_FEE_ATTEMPT_FAILED',
      paymentType: 'membership_fee',
      description: 'Membership fee payment attempt failed; no fee was posted.',
      amount: req.body && req.body.amount,
    });
    throw error;
  }
}));

app.post('/api/officer/members/:memberId/credentials', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service
    .from('members')
    .select('id, auth_user_id, full_name, email, membership_fee_paid')
    .eq('id', req.params.memberId)
    .single();
  if (memberError) {
    if (memberError.code === 'PGRST116') return res.status(404).json({ error: 'Member record not found.' });
    throw memberError;
  }
  if (!member.membership_fee_paid) return res.status(409).json({ error: 'Verify the membership fee before creating login credentials.' });
  if (!member.email) return res.status(409).json({ error: 'Add a verified email address to the member record before creating login credentials.' });
  if (member.auth_user_id) return res.status(409).json({ error: 'This member already has a linked login account.' });

  const temporaryPassword = `${randomBytes(32).toString('base64url')}A9!`;
  const { data: authData, error: authError } = await service.auth.admin.createUser({
    email: member.email,
    password: temporaryPassword,
    email_confirm: true,
    user_metadata: { full_name: member.full_name },
  });
  if (authError) {
    if (authError.code === 'email_exists' || authError.code === 'user_already_exists') {
      return res.status(409).json({ error: 'A Supabase login already exists for this email. Ask the administrator to link or reset that account instead.' });
    }
    throw authError;
  }

  const createdUser = authData.user;
  const removeCreatedUser = async (reason) => {
    const { error: deleteError } = await service.auth.admin.deleteUser(createdUser.id);
    if (deleteError) {
      console.error('Could not roll back a partially provisioned member login.', deleteError);
      throw new Error('The account could not be fully provisioned or rolled back. Contact the system administrator before retrying.');
    }
    throw reason;
  };

  let profile;
  try {
    profile = await getOrCreateProfile(createdUser);
  } catch (error) {
    await removeCreatedUser(error);
  }
  if (profile.role !== 'member' || profile.member_id !== member.id) {
    const conflict = new Error('The new login could not be safely linked to this member record.');
    conflict.status = 409;
    await removeCreatedUser(conflict);
  }

  const { error: setupError } = await service
    .from('profiles')
    .update({ must_change_password: true })
    .eq('id', createdUser.id);
  if (setupError) await removeCreatedUser(setupError);

  const { error: logError } = await service.from('transaction_logs').insert({
    member_id: member.id,
    actor_id: req.auth.user.id,
    category: 'MEMBERSHIP',
    action: 'MEMBER_LOGIN_CREATED',
    description: 'Administrator created a member login after membership fee verification.',
    metadata: { auth_user_id: createdUser.id, email: member.email },
  });
  if (logError) await removeCreatedUser(logError);

  res.status(201).json({
    email: member.email,
    temporaryPassword,
    message: 'Member login created. Copy the temporary password now; it will not be shown again.',
  });
}));

app.post('/api/officer/members/:memberId/credentials/reset', requireAdmin, asyncRoute(async (req, res) => {
  const { data: member, error: memberError } = await service
    .from('members')
    .select('id, auth_user_id, full_name, email, membership_fee_paid')
    .eq('id', req.params.memberId)
    .single();
  if (memberError) {
    if (memberError.code === 'PGRST116') return res.status(404).json({ error: 'Member record not found.' });
    throw memberError;
  }
  if (!member.membership_fee_paid) return res.status(409).json({ error: 'Verify the membership fee before resetting login credentials.' });
  if (!member.auth_user_id) return res.status(409).json({ error: 'This member does not have a linked login account yet.' });
  if (!member.email) return res.status(409).json({ error: 'Add a verified email address to the member record before resetting login credentials.' });

  const { data: profile, error: profileError } = await service
    .from('profiles')
    .select('id, member_id, role, must_change_password')
    .eq('id', member.auth_user_id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile || profile.role !== 'member' || profile.member_id !== member.id) {
    return res.status(409).json({ error: 'The login account is not safely linked to this member record.' });
  }

  const { data: authData, error: authLookupError } = await service.auth.admin.getUserById(member.auth_user_id);
  if (authLookupError) throw authLookupError;
  if (!authData.user || authData.user.email?.toLowerCase() !== member.email.toLowerCase()) {
    return res.status(409).json({ error: 'The login email does not match the member record. Update and verify the account link before resetting its password.' });
  }

  const temporaryPassword = `${randomBytes(32).toString('base64url')}A9!`;
  const { data: updatedProfile, error: setupError } = await service
    .from('profiles')
    .update({ must_change_password: true })
    .eq('id', member.auth_user_id)
    .select('id')
    .maybeSingle();
  if (setupError) throw setupError;
  if (!updatedProfile) return res.status(409).json({ error: 'The linked member profile could not be updated. No password was changed.' });

  const { error: passwordError } = await service.auth.admin.updateUserById(member.auth_user_id, {
    password: temporaryPassword,
  });
  if (passwordError) {
    if (!profile.must_change_password) {
      const { error: rollbackError } = await service
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', member.auth_user_id);
      if (rollbackError) {
        console.error('Could not restore member password-setup state after a failed password reset.', rollbackError);
        const rollbackFailure = new Error('The password reset failed and the member profile needs administrator attention.');
        rollbackFailure.status = 503;
        throw rollbackFailure;
      }
    }
    const resetFailure = new Error('Supabase could not update this member password. No new temporary password was issued.');
    resetFailure.status = 502;
    throw resetFailure;
  }

  const { error: logError } = await service.from('transaction_logs').insert({
    member_id: member.id,
    actor_id: req.auth.user.id,
    category: 'MEMBERSHIP',
    action: 'MEMBER_TEMP_PASSWORD_REISSUED',
    description: 'Administrator reset the member password and required a new password at next sign-in.',
    metadata: { auth_user_id: member.auth_user_id, email: member.email },
  });
  if (logError) console.error('Member password was reset, but the audit event could not be recorded.', logError);

  res.json({
    email: member.email,
    temporaryPassword,
    warning: logError ? 'The password was reset, but the audit log could not be saved. Notify the system administrator.' : null,
    message: 'Temporary password reset. The member must choose a new password at next sign-in.',
  });
}));

app.post('/api/officer/deposits/:noticeId/verify', requireOfficer, asyncRoute(async (req, res) => {
  let memberId = null;
  try {
    const { data: notice, error: noticeError } = await service.from('deposit_notices').select('member_id').eq('id', req.params.noticeId).maybeSingle();
    if (noticeError) throw noticeError;
    memberId = notice?.member_id || null;
    const input = validate(z.object({ reference: z.string().trim().min(2).max(120) }), req.body);
    const { data, error } = await service.rpc('verify_deposit_notice', {
      p_notice_id: req.params.noticeId, p_reference: input.reference, p_actor_id: req.auth.user.id,
    });
    if (error) throw error;
    res.json({ id: data, message: 'Deposit posted to the member ledger.' });
  } catch (error) {
    await recordFailedPaymentAttempt(req, {
      memberId,
      category: 'DEPOSIT',
      action: 'DEPOSIT_VERIFICATION_ATTEMPT_FAILED',
      paymentType: 'deposit_verification',
      description: 'Cash deposit verification failed; no ledger posting was confirmed.',
      amount: req.body && req.body.amount,
    });
    throw error;
  }
}));

app.post('/api/officer/loans/:loanId/review', requireOfficer, asyncRoute(async (req, res) => {
  const input = validate(z.object({ approved: z.boolean(), reason: z.string().trim().max(300).nullable().optional() }), req.body);
  const { data, error } = await service.rpc('review_loan_application', {
    p_loan_id: req.params.loanId, p_approved: input.approved, p_reason: input.reason || null, p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.json({ id: data, message: input.approved ? 'Loan approved.' : 'Loan rejected.' });
}));

app.post('/api/officer/loans/:loanId/payments', requireOfficer, asyncRoute(async (req, res) => {
  let memberId = null;
  try {
    const { data: loan, error: loanError } = await service.from('loans').select('member_id').eq('id', req.params.loanId).maybeSingle();
    if (loanError) throw loanError;
    memberId = loan?.member_id || null;
    const input = validate(z.object({ amount: z.number().finite().positive().max(1000000), reference: z.string().trim().min(2).max(120) }), req.body);
    const { data, error } = await service.rpc('record_loan_payment', {
      p_loan_id: req.params.loanId, p_amount: input.amount, p_reference: input.reference, p_actor_id: req.auth.user.id,
    });
    if (error) throw error;
    res.json({ id: data, message: 'Repayment recorded and loan status recalculated.' });
  } catch (error) {
    await recordFailedPaymentAttempt(req, {
      memberId,
      category: 'PAYMENT',
      action: 'LOAN_REPAYMENT_ATTEMPT_FAILED',
      paymentType: 'loan_repayment',
      description: 'Loan repayment attempt failed; no repayment was posted.',
      amount: req.body && req.body.amount,
    });
    throw error;
  }
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((error, _req, res, _next) => {
  const missingDatabaseSetup = ['42501', '42703', 'PGRST202', 'PGRST204'].includes(error.code);
  const status = missingDatabaseSetup ? 503 : Number(error.status) || 500;
  if (status >= 500) console.error(error);
  const message = missingDatabaseSetup
    ? 'Supabase is missing required member-credential schema or permissions. Run supabase/member_credentials.sql in the Supabase SQL Editor, then retry.'
    : status >= 500
      ? 'The request could not be completed. Check server logs for details.'
      : error.message;
  res.status(status).json({ error: message });
});

function sum(rows, field) {
  return rows.reduce((total, row) => total + Number(row[field] || 0), 0);
}

function getPaymentStatus(action) {
  if (['MEMBERSHIP_FEE_VERIFIED', 'DEPOSIT_VERIFIED', 'LOAN_REPAYMENT_POSTED'].includes(action)) return 'Successful';
  if ([
    'MEMBERSHIP_FEE_ATTEMPT_FAILED',
    'DEPOSIT_NOTICE_ATTEMPT_FAILED',
    'DEPOSIT_VERIFICATION_ATTEMPT_FAILED',
    'LOAN_REPAYMENT_ATTEMPT_FAILED',
  ].includes(action)) return 'Failed';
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
  return Array.from({ length: 6 }, (_value, index) => {
    const monthStart = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const nextMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
    const visible = entries.filter((entry) => new Date(entry.created_at) < nextMonth);
    return {
      month: monthStart.toLocaleDateString('en', { month: 'short' }),
      savings: sum(visible.filter((entry) => entry.account_type === 'savings'), 'amount'),
      capital: sum(visible.filter((entry) => entry.account_type === 'share_capital'), 'amount'),
    };
  });
}

// ── Treasurer: direct savings deposit ─────────────────────────────────────
function requireTreasurerOrAdmin(req, res, next) {
  const { role } = req.auth.profile;
  if (role !== 'treasurer' && role !== 'admin') {
    return res.status(403).json({ error: 'Treasurer or Administrator permissions are required.' });
  }
  next();
}

app.post('/api/officer/savings/direct', requireTreasurerOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({
    memberId: z.string().uuid(),
    amount: z.number().finite().positive().max(1_000_000),
    reference: z.string().trim().min(2).max(120),
  }), req.body);

  const { data: member, error: memberError } = await service
    .from('members').select('id').eq('id', input.memberId).maybeSingle();
  if (memberError) throw memberError;
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  // Post directly as a verified account entry
  const { data: entryId, error } = await service.rpc('treasurer_post_savings', {
    p_member_id: input.memberId,
    p_amount: input.amount,
    p_reference: input.reference,
    p_actor_id: req.auth.user.id,
  });
  if (error) throw error;
  res.status(201).json({ id: entryId, message: 'Savings deposit posted to member ledger.' });
}));

// ── Treasurer: BOD honorarium / expenses ───────────────────────────────────
app.get('/api/officer/honorarium', requireTreasurerOrAdmin, asyncRoute(async (_req, res) => {
  const { data, error } = await service
    .from('bod_honorarium')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ records: data || [] });
}));

app.post('/api/officer/honorarium', requireTreasurerOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({
    recipient: z.string().trim().min(1).max(160),
    role: z.string().trim().max(80).optional().default(''),
    amount: z.number().finite().positive().max(1_000_000),
    type: z.enum(['honorarium', 'expense', 'allowance', 'other']),
    description: z.string().trim().max(500).optional().default(''),
    period: z.string().trim().max(80).optional().default(''),
  }), req.body);
  const { data, error } = await service
    .from('bod_honorarium')
    .insert({ ...input, recorded_by: req.auth.user.id })
    .select('id')
    .single();
  if (error) throw error;
  res.status(201).json({ id: data.id, message: 'Honorarium/expense recorded.' });
}));

// ── Secretary: officer announcement management ─────────────────────────────
function requireSecretaryOrAdmin(req, res, next) {
  const { role } = req.auth.profile;
  if (role !== 'secretary' && role !== 'admin') {
    return res.status(403).json({ error: 'Secretary or Administrator permissions are required.' });
  }
  next();
}

app.get('/api/officer/announcements', requireOfficer, asyncRoute(async (_req, res) => {
  const { data, error } = await service
    .from('announcements')
    .select('id, title, body, published, published_at, created_at')
    .order('created_at', { ascending: false });
  if (error) throw error;
  res.json({ announcements: data || [] });
}));

app.post('/api/officer/announcements', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({
    title: z.string().trim().min(1).max(300),
    body: z.string().trim().min(1).max(5000),
    published: z.boolean().optional().default(false),
  }), req.body);
  const now = new Date().toISOString();
  const { data, error } = await service
    .from('announcements')
    .insert({
      title: input.title,
      body: input.body,
      published: input.published,
      published_at: input.published ? now : null,
    })
    .select('id')
    .single();
  if (error) throw error;
  res.status(201).json({ id: data.id, message: 'Announcement created.' });
}));

app.patch('/api/officer/announcements/:id', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const input = validate(z.object({
    published: z.boolean().optional(),
    title: z.string().trim().min(1).max(300).optional(),
    body: z.string().trim().min(1).max(5000).optional(),
  }), req.body);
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

// ── Secretary: papers / file repository ───────────────────────────────────
const multer = multerPkg;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter(_req, file, cb) {
    const allowed = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain',
    ];
    cb(null, allowed.includes(file.mimetype));
  },
});

app.get('/api/officer/papers', requireOfficer, asyncRoute(async (_req, res) => {
  const { data, error } = await service
    .from('cooperative_papers')
    .select('id, original_name, mime_type, size, category, description, storage_path, created_at, uploaded_by')
    .order('created_at', { ascending: false });
  if (error) throw error;

  // Generate signed URLs for each file
  const files = await Promise.all((data || []).map(async (file) => {
    if (!file.storage_path) return { ...file, url: null };
    const { data: urlData, error: urlError } = await service.storage
      .from('coop-papers')
      .createSignedUrl(file.storage_path, 3600); // 1 hour
    return { ...file, url: urlError ? null : urlData?.signedUrl };
  }));
  res.json({ files });
}));

app.post(
  '/api/officer/papers',
  requireSecretaryOrAdmin,
  upload.single('file'),
  asyncRoute(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received.' });
    const category = req.body.category || 'general';
    const description = req.body.description || '';
    const ext = req.file.originalname.split('.').pop() || 'bin';
    const storagePath = `${category}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

    const { error: uploadError } = await service.storage
      .from('coop-papers')
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });
    if (uploadError) throw uploadError;

    const { data, error } = await service
      .from('cooperative_papers')
      .insert({
        original_name: req.file.originalname,
        mime_type: req.file.mimetype,
        size: req.file.size,
        category,
        description,
        storage_path: storagePath,
        uploaded_by: req.auth.user.id,
      })
      .select('id')
      .single();
    if (error) {
      // Roll back storage upload
      await service.storage.from('coop-papers').remove([storagePath]);
      throw error;
    }
    res.status(201).json({ id: data.id, message: 'File uploaded.' });
  }),
);

app.delete('/api/officer/papers/:id', requireSecretaryOrAdmin, asyncRoute(async (req, res) => {
  const { data: file, error: fetchError } = await service
    .from('cooperative_papers')
    .select('id, storage_path')
    .eq('id', req.params.id)
    .maybeSingle();
  if (fetchError) throw fetchError;
  if (!file) return res.status(404).json({ error: 'File not found.' });

  if (file.storage_path) {
    await service.storage.from('coop-papers').remove([file.storage_path]);
  }
  const { error } = await service.from('cooperative_papers').delete().eq('id', req.params.id);
  if (error) throw error;
  res.json({ message: 'File deleted.' });
}));

app.listen(port, () => console.log(`COOPTRACK API listening on http://localhost:${port}`));
