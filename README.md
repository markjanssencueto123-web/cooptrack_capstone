# COOPTRACK e-Portal — NProFaCo

React/Vite and Express application for the Naujan Progressive Farmers Cooperative (NProFaCo), Barangay Barcenaga, Naujan, Oriental Mindoro. The UI follows the supplied COOPTRACK reference: responsive green cooperative styling, public landing page, member dashboard and officer workspace.

## Requirements

- Node.js 20+ and npm
- A Supabase project with its URL, anon key and service-role key
- Git

## Local setup

1. Install packages:

   ```powershell
   npm install
   ```

2. Configure environment variables:

   ```powershell
   Copy-Item .env.example .env
   ```

   Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `CLIENT_ORIGIN` in `.env`. The service-role key is server-only; never add it to a `VITE_` variable or commit `.env`.

3. In the Supabase SQL Editor, apply `supabase/schema.sql` once as the baseline migration, then run `supabase/seed.sql`. The schema creates the application tables, audit and financial RPCs, auth profile trigger, RLS policies and the required server-role grants. For an existing installation, run `supabase/member_credentials.sql` to add first-login password setup and all service-role grants. To repair the configured `admin@admin.com` login, create that Auth user and run `supabase/fix_admin_login.sql`. The seed contains the public cooperative meeting announcement only; it creates no sample members, passwords or financial balances.

4. In Supabase Authentication settings, enable the email provider and require email confirmation. Invite/create member and officer accounts through Supabase Auth using the same email address used for the approved membership record. The auth trigger links an account to a matching member. New profiles default to the `member` role. The public homepage has separate **Member Login** and **Officer Login** buttons; the latter accepts only profiles with an officer role. Promote designated officers in the SQL Editor after verifying their auth user ID:

   ```sql
   update public.profiles
   set role = 'treasurer'
   where id = 'AUTH_USER_UUID';
   ```

   Supported officer roles are `treasurer`, `secretary`, `chairperson`, and `admin`. Keep officer provisioning restricted to trusted administrators.
   Never add a default password or privileged login credentials to frontend code or seed scripts. Set/reset officer passwords through Supabase Auth and use a unique, strong password.

5. Start the API and frontend in separate PowerShell terminals:

   ```powershell
   npm run server
   ```

   ```powershell
   npm run dev
   ```

   Open the Vite URL (normally `http://localhost:5173`). The Vite development server proxies `/api` requests to Express on port 3001. `GET /api/health` is the API health check.

6. Create a production frontend build:

   ```powershell
   npm run build
   ```

## Application workflows

- Prospective members submit an application from the public landing page. An officer reviews and classifies it as `Regular Member` or `Contributing Farmer Member`, then verifies the in-person membership fee in the officer console.
- An administrator can create a member login only after the membership fee is verified and the member has an email address. COOPTRACK generates a random temporary password, displays it once, and requires the member to set a new password at first sign-in. If the password was not copied or needs to be replaced, an administrator can reset it from the member register; the previous password stops working and the new one is shown once. Password resets are audit logged. Share temporary credentials privately.
- Member deposit notices are requests only. Cash is paid at the cooperative office; only an authorized officer can enter the official receipt/reference and post the verified amount to the ledger. There is no bank or payment-gateway integration.
- Member and officer transaction history records successful payment postings and failed payment attempts with database timestamps. Failed attempts are audit entries only and never update balances.
- Loan interest is computed as `(days × principal × 0.02) / 30`; total payable is principal plus interest. Applications remain pending until an officer approves or rejects them. Approved loans begin as `Active Debt`; verified partial and final repayments produce `Partly Paid` and `Fully Paid` statuses.
- Savings interest shown in the member dashboard is a 4% annual simple-interest estimate accrued by deposit age. It is not a posted dividend, promised return, or substitute for cooperative-approved dividend declarations.
- An approved member account is linked by matching the invited Supabase Auth email. If an account already exists when the application is approved, the approval workflow links it. Member profile updates are limited to contact and farm details.
- Officer reports can be printed or exported as CSV. Transaction events are recorded with `timestamptz`, actor, member and reference metadata.

## Git workflow

Initialize this folder once, then stage and commit the project:

```powershell
git init
git branch -M main
git add .
git commit -m "Build COOPTRACK cooperative management portal"
```

For ongoing work, create a feature branch, make focused commits, then merge through review:

```powershell
git switch -c feature/member-ledger
# make and verify changes
git add .
git commit -m "Add member ledger workflow"
git switch main
git merge --no-ff feature/member-ledger
```

`.gitignore` excludes `node_modules`, `.env`, build outputs and local logs. Commit `.env.example`, never `.env`.

## ISO/IEC 25010 quality checklist

- [x] **Functional suitability:** membership, ledgers, deposits, loan lifecycle, logs and summary reporting are implemented as distinct workflows.
- [x] **Reliability:** balance-changing actions run through database transactions/RPCs with row locks; duplicate or invalid status transitions are rejected.
- [x] **Usability:** responsive layout, clear pending/verified states, explanatory loan estimates and accessible form labels.
- [x] **Efficiency:** targeted summary endpoints, indexed member lookups, bounded audit history and Vite production bundling.
- [x] **Security:** JWT verification, server-side role checks, service credentials restricted to Express, validated inputs, RLS read policies and no browser-side financial writes.
- [x] **Maintainability:** modular JSX components, isolated API/data helpers, explicit SQL schema and environment template.
- [x] **Compatibility:** standards-based React, browser fetch, Supabase PostgreSQL and CSV/print output.
- [x] **Portability:** Node/Vite scripts and environment-based project settings; no absolute local file paths.

Before deployment, verify backups, email verification, officer account provisioning, RLS policies and financial procedures with the cooperative. Apply schema changes through reviewed migrations rather than editing a live database ad hoc.
