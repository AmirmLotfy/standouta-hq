-- Standouta HQ schema. Lives in schema "hq" next to the existing "app" prospecting tables.
-- Nothing here touches schema app, auth or public.
create schema if not exists hq;
set search_path to hq, public;

-- ---------- Better Auth (email + password, admin plugin) ----------
create table if not exists "user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  role text,
  banned boolean default false,
  "banReason" text,
  "banExpires" timestamptz,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create table if not exists session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references "user"(id) on delete cascade,
  "impersonatedBy" text
);
create table if not exists account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references "user"(id) on delete cascade,
  "accessToken" text, "refreshToken" text, "idToken" text,
  "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz,
  scope text, password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create table if not exists verification (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);

-- ---------- Team ----------
-- role: owner (Amir) sees everything; manager (Nouran) sees all team work except owner-private items;
-- member (Shahd, Osama) sees the shared prospect pool and their own work.
create table if not exists members (
  user_id text primary key references "user"(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  role text not null default 'member' check (role in ('owner','manager','member')),
  title text,
  send_as text,
  signature text,
  color text not null default '#99c3e8',
  monthly_contact_target int not null default 50,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- Prospects ----------
create table if not exists prospects (
  id uuid primary key default gen_random_uuid(),
  company text not null,
  website text,
  domain text unique,
  industry text,
  city text,
  country text default 'SA',
  linkedin text,
  socials text[] not null default '{}',
  emails text[] not null default '{}',
  phones text[] not null default '{}',
  whatsapp text,
  fit_class int check (fit_class between 1 and 5),
  importance numeric,
  suggested_services text[] not null default '{}',
  main_pain text,
  legacy_notes text,                 -- research notes carried over from the earlier prospecting app
  consent text not null default 'unknown',
  do_not_contact text,               -- bounced, opted-out, do-not-contact
  owner_id text references members(user_id) on delete set null,
  stage text not null default 'new' check (stage in ('new','researched','contacted','follow_up','replied','meeting','proposal','won','lost','no_reply')),
  is_hero boolean not null default false,
  hero_idea text,
  deal_value numeric,
  currency text not null default 'SAR',
  lost_reason text,
  next_action_at timestamptz,
  last_contacted_at timestamptz,
  last_reply_at timestamptz,
  source text not null default 'manual',
  source_id text,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists prospects_owner_stage on prospects (owner_id, stage);
create index if not exists prospects_stage on prospects (stage);
create index if not exists prospects_search on prospects using gin (to_tsvector('simple', company || ' ' || coalesce(domain,'') || ' ' || coalesce(city,'') || ' ' || coalesce(industry,'')));

create table if not exists contacts (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references prospects on delete cascade,
  name text not null,
  title text, email text, phone text, linkedin text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists contacts_prospect on contacts (prospect_id);
create index if not exists contacts_email on contacts (lower(email));

create table if not exists research (
  prospect_id uuid primary key references prospects on delete cascade,
  checks jsonb not null default '{}',
  notes text,
  opportunities text[] not null default '{}',
  language text not null default 'en',
  updated_by text references members(user_id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists emails (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid references prospects on delete cascade,
  sender_id text references members(user_id) on delete set null,
  direction text not null default 'out' check (direction in ('out','in')),
  from_addr text, to_addr text, cc text,
  subject text, body text,
  status text not null default 'draft' check (status in ('draft','scheduled','sent','failed','cancelled')),
  step int not null default 0,
  scheduled_at timestamptz,
  sent_at timestamptz,
  message_id text,
  in_reply_to text,
  error text,
  ai_model text,
  created_at timestamptz not null default now()
);
create index if not exists emails_prospect on emails (prospect_id, created_at desc);
create index if not exists emails_due on emails (status, scheduled_at);
create unique index if not exists emails_message_id_uq on emails (message_id) where message_id is not null;

create table if not exists activities (
  id bigint generated always as identity primary key,
  prospect_id uuid references prospects on delete cascade,
  actor_id text references members(user_id) on delete set null,
  kind text not null,
  points int not null default 0,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists activities_actor on activities (actor_id, created_at desc);
create index if not exists activities_prospect on activities (prospect_id, created_at desc);

-- ---------- Delivery ----------
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid references prospects on delete set null,
  name text not null,
  services text[] not null default '{}',
  status text not null default 'active' check (status in ('active','paused','delivered')),
  account_manager_id text references members(user_id) on delete set null,
  starts_on date, due_on date,
  value numeric, currency text not null default 'SAR',
  created_at timestamptz not null default now()
);

create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  priority int not null default 2,
  assignee_id text references members(user_id) on delete set null,
  created_by text references members(user_id) on delete set null,
  due_at timestamptz,
  prospect_id uuid references prospects on delete cascade,
  project_id uuid references projects on delete cascade,
  is_private boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tasks_assignee on tasks (assignee_id, status);

create table if not exists events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'meeting',
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  prospect_id uuid references prospects on delete cascade,
  project_id uuid references projects on delete cascade,
  owner_id text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Quotes & contracts ----------
create table if not exists quotes (
  id uuid primary key default gen_random_uuid(),
  number text unique not null default ('Q-' || to_char(now(),'YYMM') || '-' || substr(md5(random()::text),1,4)),
  prospect_id uuid references prospects on delete set null,
  title text not null,
  currency text not null default 'SAR',
  items jsonb not null default '[]',
  discount numeric not null default 0,
  vat_pct numeric not null default 15,
  notes text,
  language text not null default 'en',
  status text not null default 'draft',
  valid_until date,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists contract_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  language text not null default 'en',
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists contracts (
  id uuid primary key default gen_random_uuid(),
  number text unique not null default ('C-' || to_char(now(),'YYMM') || '-' || substr(md5(random()::text),1,4)),
  prospect_id uuid references prospects on delete set null,
  quote_id uuid references quotes on delete set null,
  template_id uuid references contract_templates on delete set null,
  title text not null,
  body text not null,
  status text not null default 'draft',
  sent_at timestamptz,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------- Money ----------
create table if not exists kpi_quarters (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  quarter int not null check (quarter between 1 and 4),
  currency text not null default 'SAR',
  revenue_target numeric not null default 0,
  profit_target numeric not null default 0,
  deals_target int not null default 0,
  notes text,
  unique (year, quarter)
);
create table if not exists profit_shares (
  quarter_id uuid references kpi_quarters on delete cascade,
  member_id text references members(user_id) on delete cascade,
  pct numeric not null check (pct >= 0 and pct <= 100),
  primary key (quarter_id, member_id)
);
create table if not exists money_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('revenue','expense')),
  amount numeric not null,
  currency text not null default 'SAR',
  occurred_on date not null default current_date,
  project_id uuid references projects on delete set null,
  note text,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists settings (key text primary key, value jsonb not null);
insert into settings (key, value) values
  ('targets', '{"team_contacts_per_month":100,"hero_proposals_per_month":5}'),
  ('points', '{"researched":2,"email_sent":3,"follow_up_sent":1,"call":2,"reply":10,"meeting":20,"proposal":30,"won":100,"hero_picked":5}'),
  ('follow_up_days', '[3,7,14]'),
  ('fx_to_sar', '{"SAR":1,"EGP":0.077,"USD":3.75}')
on conflict (key) do nothing;

create or replace function touch() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists prospects_touch on prospects;
create trigger prospects_touch before update on prospects for each row execute function touch();
