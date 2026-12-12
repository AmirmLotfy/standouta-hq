-- Both approvals, queued invites, and double-entry finance for Standouta and its clients.

-- ---------- Amir and Nouran both approve each version ----------
alter table docs add column if not exists approvals jsonb not null default '{}';   -- {user_id: content hash they approved}
update docs set approvals = jsonb_build_object(coalesce(approved_by, (select user_id from members where role = 'owner' order by created_at limit 1)), approved_hash)
  where approval_status = 'approved' and approved_hash is not null and approvals = '{}';

-- ---------- Invites Amir asked for (sent once by the app, never twice) ----------
create table if not exists pending_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  role text not null check (role in ('manager','member')),
  title text,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  error text,
  tried_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
insert into pending_invites (email, full_name, role, title) values
  ('nouran@standouta.com', 'Nouran', 'manager', 'Operations Manager'),
  ('shahd@standouta.com', 'Shahd', 'member', 'Account Manager'),
  ('osama@standouta.com', 'Osama', 'member', 'Social Media & Media Buying')
on conflict (email) do nothing;
-- Anyone already on the team doesn't need an invite.
update pending_invites i set status = 'sent', sent_at = now() where exists (select 1 from members m where lower(m.email) = i.email and m.onboarded_at is not null);

-- ---------- Chart of accounts ----------
create table if not exists fin_accounts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  name_ar text,
  type text not null check (type in ('asset','liability','equity','income','expense')),
  subtype text,                -- money, receivable, vat_in, payable, vat_out, share_payable, retained, direct, operating, other
  currency text,               -- money accounts hold one currency
  is_money boolean not null default false,
  is_system boolean not null default false,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);
insert into fin_accounts (code, name, name_ar, type, subtype, currency, is_money, is_system) values
  ('1000', 'Cash (EGP)', 'النقدية (جنيه)', 'asset', 'money', 'EGP', true, false),
  ('1010', 'Bank (SAR)', 'البنك (ريال)', 'asset', 'money', 'SAR', true, false),
  ('1020', 'Bank (EGP)', 'البنك (جنيه)', 'asset', 'money', 'EGP', true, false),
  ('1030', 'Bank (USD)', 'البنك (دولار)', 'asset', 'money', 'USD', true, false),
  ('1100', 'Client balances (receivable)', 'ذمم العملاء', 'asset', 'receivable', null, false, true),
  ('1200', 'VAT paid on purchases', 'ضريبة المدخلات', 'asset', 'vat_in', null, false, true),
  ('2000', 'Bills to pay (payable)', 'ذمم الموردين', 'liability', 'payable', null, false, true),
  ('2100', 'VAT collected from clients', 'ضريبة المخرجات', 'liability', 'vat_out', null, false, true),
  ('2200', 'Profit share owed to the team', 'أرباح مستحقة للفريق', 'liability', 'share_payable', null, false, true),
  ('2300', 'Client deposits and advances', 'دفعات مقدمة من العملاء', 'liability', 'advance', null, false, true),
  ('3000', 'Owner capital', 'رأس المال', 'equity', 'capital', null, false, true),
  ('3100', 'Owner drawings', 'مسحوبات المالك', 'equity', 'drawings', null, false, true),
  ('3200', 'Retained earnings', 'أرباح محتجزة', 'equity', 'retained', null, false, true),
  ('4000', 'Project revenue', 'إيرادات المشاريع', 'income', 'revenue', null, false, true),
  ('4100', 'Retainer revenue', 'إيرادات الاشتراكات الشهرية', 'income', 'revenue', null, false, false),
  ('4200', 'Client ad spend recharged', 'إعادة تحميل إنفاق الإعلانات', 'income', 'revenue', null, false, false),
  ('4900', 'Other income', 'إيرادات أخرى', 'income', 'other', null, false, true),
  ('4950', 'Currency gains and losses', 'فروق العملة', 'income', 'fx', null, false, true),
  ('5000', 'Freelancers and subcontractors', 'مستقلون ومقاولون', 'expense', 'direct', null, false, false),
  ('5100', 'Client ad spend', 'إنفاق إعلاني للعملاء', 'expense', 'direct', null, false, false),
  ('5150', 'Hosting, domains and licences for clients', 'استضافة ونطاقات وتراخيص للعملاء', 'expense', 'direct', null, false, false),
  ('5300', 'Salaries', 'الرواتب', 'expense', 'operating', null, false, false),
  ('5350', 'Profit share and bonuses', 'حصص الأرباح والمكافآت', 'expense', 'operating', null, false, true),
  ('5400', 'Software and subscriptions', 'البرامج والاشتراكات', 'expense', 'operating', null, false, false),
  ('5500', 'Rent and office', 'الإيجار والمكتب', 'expense', 'operating', null, false, false),
  ('5600', 'Marketing for Standouta', 'تسويق ستاندأوتا', 'expense', 'operating', null, false, false),
  ('5700', 'Bank and payment fees', 'رسوم بنكية', 'expense', 'operating', null, false, false),
  ('5800', 'Government fees and taxes', 'رسوم حكومية وضرائب', 'expense', 'operating', null, false, false),
  ('5850', 'Travel and meetings', 'السفر والاجتماعات', 'expense', 'operating', null, false, false),
  ('5900', 'Other expenses', 'مصروفات أخرى', 'expense', 'operating', null, false, true)
on conflict (code) do nothing;

-- ---------- Journal (double entry) ----------
create table if not exists journal_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null,
  memo text not null,
  source_kind text not null default 'manual' check (source_kind in ('manual','invoice','payment','bill','bill_payment','money_entry','transfer','share_payout','opening','reversal')),
  source_id uuid,
  source_hash text,                -- what was posted, so a later change re-posts
  currency text not null default 'SAR',
  fx_rate numeric not null default 1,   -- 1 unit of currency in SAR
  client_id uuid references clients on delete set null,
  project_id uuid references projects on delete set null,
  reversed_by uuid references journal_entries on delete set null,
  reverses uuid references journal_entries on delete set null,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists journal_entries_date on journal_entries (entry_date);
create index if not exists journal_entries_source on journal_entries (source_kind, source_id);
create unique index if not exists journal_entries_live_source on journal_entries (source_kind, source_id) where reversed_by is null and source_id is not null and source_kind <> 'reversal';

create table if not exists journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null references journal_entries on delete cascade,
  account_id uuid not null references fin_accounts,
  debit numeric not null default 0 check (debit >= 0),
  credit numeric not null default 0 check (credit >= 0),
  base_debit numeric not null default 0,      -- in SAR
  base_credit numeric not null default 0,
  client_id uuid references clients on delete set null,
  project_id uuid references projects on delete set null,
  native numeric,                              -- signed amount in the account's own currency when it differs from the entry's
  memo text
);
create index if not exists journal_lines_account on journal_lines (account_id);
create index if not exists journal_lines_client on journal_lines (client_id);

-- ---------- Vendors and bills (money out) ----------
create table if not exists vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text,                 -- freelancer, software, landlord, ads, government, other
  email text,
  default_account_id uuid references fin_accounts on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create table if not exists bills (
  id uuid primary key default gen_random_uuid(),
  bill_date date not null default current_date,
  due_date date,
  vendor_id uuid references vendors on delete set null,
  description text not null,
  account_id uuid not null references fin_accounts,
  currency text not null default 'SAR',
  amount numeric not null check (amount > 0),     -- before VAT
  vat numeric not null default 0 check (vat >= 0),
  client_id uuid references clients on delete set null,
  project_id uuid references projects on delete set null,
  billable boolean not null default false,        -- to be recharged to the client
  paid_on date,
  paid_from uuid references fin_accounts on delete set null,
  repeat_monthly boolean not null default false,
  repeated_from uuid references bills on delete set null,
  reference text,
  receipt_url text,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists bills_touch on bills;
create trigger bills_touch before update on bills for each row execute function touch();
create index if not exists bills_date on bills (bill_date desc);

-- Which money account a client payment landed in.
alter table payments add column if not exists account_id uuid references fin_accounts on delete set null;

-- Money moved between Standouta's own accounts (also owner capital in, drawings out and profit-share payouts).
create table if not exists transfers (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'transfer' check (kind in ('transfer','capital','drawing','share_payout')),
  moved_on date not null default current_date,
  from_account uuid references fin_accounts,
  to_account uuid references fin_accounts,
  amount numeric not null check (amount > 0),        -- in the from-account currency (or to-account for capital)
  received numeric,                                  -- in the to-account currency when it differs
  member_id text references members(user_id) on delete set null,
  note text,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);
alter table journal_entries drop constraint if exists journal_entries_source_kind_check;
alter table journal_entries add constraint journal_entries_source_kind_check check (source_kind in ('manual','invoice','payment','bill','bill_payment','money_entry','transfer','share_payout','opening','reversal'));

insert into settings (key, value) values ('finance', '{"base":"SAR","fiscal_year_start":1}') on conflict (key) do nothing;
