-- Clients, one document system for quotes / invoices / contracts, and the client portal.
-- Runs once at build time with search_path hq, public.

-- ---------- Clients ----------
create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  prospect_id uuid unique references prospects on delete set null,
  website text,
  industry text,
  country text not null default 'SA',
  city text,
  address text,
  vat_number text,
  cr_number text,
  currency text not null default 'SAR',
  language text not null default 'en' check (language in ('en','ar')),
  status text not null default 'active' check (status in ('lead','active','paused','past')),
  account_manager_id text references members(user_id) on delete set null,
  notes text,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists clients_touch on clients;
create trigger clients_touch before update on clients for each row execute function touch();

create table if not exists client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  name text not null,
  title text,
  email text,
  phone text,
  is_primary boolean not null default false,
  signs_contracts boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists client_contacts_client on client_contacts (client_id);

-- ---------- Projects get a client, progress and milestones ----------
alter table projects add column if not exists client_id uuid references clients on delete set null;
alter table projects add column if not exists summary text;
alter table projects add column if not exists visible_to_client boolean not null default true;
create table if not exists project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  title text not null,
  due_on date,
  done_at timestamptz,
  visible_to_client boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists project_milestones_project on project_milestones (project_id, sort);
create table if not exists project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  author_id text references members(user_id) on delete set null,
  body text not null,
  link text,
  visible_to_client boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists project_updates_project on project_updates (project_id, created_at desc);

-- ---------- Documents: quotes, invoices, contracts ----------
create table if not exists doc_counters (kind text, year int, n int not null default 0, primary key (kind, year));

create table if not exists docs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quote','invoice','contract')),
  number text unique not null,
  client_id uuid references clients on delete set null,
  prospect_id uuid references prospects on delete set null,
  project_id uuid references projects on delete set null,
  parent_id uuid references docs on delete set null,       -- invoice or contract made from a quote
  title text not null,
  language text not null default 'en' check (language in ('en','ar')),
  currency text not null default 'SAR',
  intro text,                                               -- short opening / summary of the proposal
  items jsonb not null default '[]',                        -- [{name, description, qty, unit, price, discount_pct, optional, selected}]
  discount numeric not null default 0,                      -- whole-document discount, as an amount
  vat_pct numeric not null default 15,
  milestones jsonb not null default '[]',                   -- payment schedule [{label, pct, due}]
  timeline jsonb not null default '[]',                     -- delivery phases [{phase, duration, details}]
  terms text,                                               -- terms, exclusions, revisions
  body text,                                                -- contract text (markdown with headings)
  issue_date date not null default current_date,
  due_date date,                                            -- invoices: due date; quotes: valid until
  status text not null default 'draft' check (status in ('draft','sent','viewed','accepted','declined','signed','partial','paid','void')),
  public_token text unique not null,
  sent_at timestamptz,
  first_viewed_at timestamptz,
  last_viewed_at timestamptz,
  view_count int not null default 0,
  accepted_at timestamptz,
  accepted_name text,
  accepted_title text,
  accepted_ip text,
  declined_reason text,
  paid_amount numeric not null default 0,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists docs_touch on docs;
create trigger docs_touch before update on docs for each row execute function touch();
create index if not exists docs_client on docs (client_id, created_at desc);
create index if not exists docs_kind_status on docs (kind, status);

create table if not exists doc_events (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references docs on delete cascade,
  kind text not null,          -- created, edited, sent, viewed, accepted, declined, signed, changes_requested, payment, void, reminder
  actor_id text references members(user_id) on delete set null,
  actor_label text,            -- client name when the client did it
  note text,
  created_at timestamptz not null default now()
);
create index if not exists doc_events_doc on doc_events (doc_id, created_at desc);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  doc_id uuid not null references docs on delete cascade,
  amount numeric not null check (amount > 0),
  paid_on date not null default current_date,
  method text,
  note text,
  money_entry_id uuid references money_entries on delete set null,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);

-- Reusable price list the editor and Claude pick from. Prices stay empty until Amir sets them.
create table if not exists catalog_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_ar text,
  description text,
  description_ar text,
  unit text not null default 'project',
  price numeric,
  currency text not null default 'SAR',
  service text,
  active boolean not null default true,
  sort int not null default 0
);
insert into catalog_items (name, name_ar, unit, service, sort)
select x.name, x.name_ar, x.unit, x.name, x.sort from (values
  ('Website design & development', 'تصميم وتطوير موقع إلكتروني', 'project', 1),
  ('E-commerce store', 'متجر إلكتروني', 'project', 2),
  ('Mobile app', 'تطبيق جوال', 'project', 3),
  ('AI solution / automation', 'حلول الذكاء الاصطناعي والأتمتة', 'project', 4),
  ('SaaS / custom software', 'برمجيات مخصصة', 'project', 5),
  ('Branding & identity', 'الهوية البصرية', 'project', 6),
  ('Social media design', 'تصميم محتوى التواصل الاجتماعي', 'month', 7),
  ('Content writing', 'كتابة المحتوى', 'month', 8),
  ('Marketing strategy', 'استراتيجية التسويق', 'project', 9),
  ('Media buying', 'إدارة الحملات الإعلانية', 'month', 10),
  ('SEO', 'تحسين الظهور في محركات البحث', 'month', 11)
) as x(name, name_ar, unit, sort)
where not exists (select 1 from catalog_items);

-- Company details printed on every document. Bank details stay empty until Amir adds them.
insert into settings (key, value) values ('company', jsonb_build_object(
  'brand', 'Standouta',
  'legal_name', 'Frameless',
  'legal_name_ar', 'فريملس',
  'tagline', 'Digital studio for brands in Saudi Arabia and Egypt',
  'country', 'Egypt',
  'website', 'standouta.com',
  'email', 'hello@standouta.com',
  'address', '',
  'tax_number', '',
  'cr_number', '',
  'payment_details', '',
  'quote_valid_days', 14,
  'invoice_due_days', 7,
  'default_terms', E'Each deliverable includes two rounds of revisions.\nThe client supplies content, access and approvals on time.\nAnything not listed is out of scope and quoted separately.',
  'default_terms_ar', E'يشمل كل مُخرَج جولتين من التعديلات.\nيلتزم العميل بتوفير المحتوى والصلاحيات والموافقات في وقتها.\nأي عمل غير مذكور يُسعَّر بشكل منفصل.'
)) on conflict (key) do nothing;

alter table contract_templates add column if not exists is_default boolean not null default false;
update contract_templates set is_default = true where name in ('Services agreement', 'اتفاقية تقديم خدمات');

-- ---------- Client portal ----------
create table if not exists portal_users (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  contact_id uuid references client_contacts on delete set null,
  email text not null unique,
  name text not null,
  password_hash text,
  is_active boolean not null default true,
  invited_by text references members(user_id) on delete set null,
  invited_at timestamptz,
  last_login_at timestamptz,
  failed_logins int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists portal_sessions (
  token_hash text primary key,
  portal_user_id uuid not null references portal_users on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists portal_tokens (
  token_hash text primary key,
  portal_user_id uuid not null references portal_users on delete cascade,
  purpose text not null check (purpose in ('invite','reset')),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table if not exists client_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  project_id uuid references projects on delete set null,
  portal_user_id uuid references portal_users on delete set null,
  created_by text references members(user_id) on delete set null,
  kind text not null default 'edit' check (kind in ('edit','question','new_work','bug')),
  title text not null,
  body text not null,
  links text[] not null default '{}',
  priority text not null default 'normal' check (priority in ('low','normal','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','waiting_client','done','declined')),
  task_id uuid references tasks on delete set null,
  doc_id uuid references docs on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists client_requests_touch on client_requests;
create trigger client_requests_touch before update on client_requests for each row execute function touch();
create index if not exists client_requests_client on client_requests (client_id, status);

create table if not exists request_comments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references client_requests on delete cascade,
  member_id text references members(user_id) on delete set null,
  portal_user_id uuid references portal_users on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists meeting_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients on delete cascade,
  portal_user_id uuid references portal_users on delete set null,
  project_id uuid references projects on delete set null,
  topic text not null,
  details text,
  mode text not null default 'online' check (mode in ('online','in_person','phone')),
  options timestamptz[] not null default '{}',
  minutes int not null default 30,
  status text not null default 'requested' check (status in ('requested','confirmed','declined','cancelled')),
  confirmed_at timestamptz,
  event_id uuid references events on delete set null,
  staff_note text,
  created_at timestamptz not null default now()
);
create index if not exists meeting_requests_client on meeting_requests (client_id, status);

alter table events add column if not exists client_id uuid references clients on delete set null;
alter table events add column if not exists meeting_link text;
