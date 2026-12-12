-- Connections (encrypted secrets), proper notes, saved prospect views, tags.
set search_path to hq, public;

-- Secrets are encrypted in the app with SECRETS_KEY (kept in Vercel, never in the database). Only ciphertext is stored here.
create table if not exists secrets (
  name text primary key,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  hint text,                          -- last 4 characters, to recognise which key is saved
  updated_by text references members(user_id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references prospects on delete cascade,
  author_id text references members(user_id) on delete set null,
  body text not null,
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists notes_prospect on notes (prospect_id, pinned desc, created_at desc);

-- Earlier quick notes were kept as activities; copy them over once.
insert into notes (prospect_id, author_id, body, created_at)
select a.prospect_id, a.actor_id, a.meta->>'note', a.created_at
from activities a
where a.kind = 'note' and coalesce(a.meta->>'note', '') <> '' and a.prospect_id is not null
  and not exists (select 1 from notes n where n.prospect_id = a.prospect_id and n.body = a.meta->>'note');

create table if not exists saved_views (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references members(user_id) on delete cascade,
  name text not null,
  query text not null,               -- the filter/view state as a URL query string
  shared boolean not null default false,
  created_at timestamptz not null default now()
);

alter table prospects add column if not exists tags text[] not null default '{}';
create index if not exists prospects_stage on prospects (stage);
create index if not exists prospects_owner on prospects (owner_id);
