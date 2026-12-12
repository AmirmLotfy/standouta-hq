-- Team tools: richer tasks, chat and tickets, high-value prospect briefs, profiles and onboarding, activity inside HQ.

-- ---------- Profiles and onboarding ----------
alter table members add column if not exists avatar text;            -- small data URL (resized in the browser to 256px)
alter table members add column if not exists phone text;
alter table members add column if not exists bio text;
alter table members add column if not exists onboarded_at timestamptz;
update members set onboarded_at = coalesce(onboarded_at, now()) where role = 'owner';

-- ---------- Tasks ----------
alter table tasks drop constraint if exists tasks_status_check;
alter table tasks add constraint tasks_status_check check (status in ('todo','doing','review','done'));
-- Priorities become P1 urgent, P2 high, P3 normal, P4 low (was 1 high, 2 normal, 3 low).
update tasks set priority = case priority when 1 then 2 when 2 then 3 when 3 then 4 else priority end;
alter table tasks alter column priority set default 3;
alter table tasks add column if not exists checklist jsonb not null default '[]';   -- [{text, done}]
alter table tasks add column if not exists labels text[] not null default '{}';
alter table tasks add column if not exists links text[] not null default '{}';
alter table tasks add column if not exists client_id uuid references clients on delete set null;
alter table tasks add column if not exists estimate_hours numeric;
alter table tasks add column if not exists started_at timestamptz;
alter table tasks add column if not exists updated_at timestamptz not null default now();
drop trigger if exists tasks_touch on tasks;
create trigger tasks_touch before update on tasks for each row execute function touch();
create table if not exists task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks on delete cascade,
  author_id text references members(user_id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists task_comments_task on task_comments (task_id, created_at);

-- ---------- Chat and tickets ----------
create table if not exists tickets (
  id uuid primary key default gen_random_uuid(),
  number serial,
  title text not null,
  body text,
  kind text not null default 'request' check (kind in ('request','question','problem','idea')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','blocked','done')),
  created_by text references members(user_id) on delete set null,
  assignee_id text references members(user_id) on delete set null,
  due_at timestamptz,
  prospect_id uuid references prospects on delete set null,
  client_id uuid references clients on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists tickets_touch on tickets;
create trigger tickets_touch before update on tickets for each row execute function touch();
create index if not exists tickets_status on tickets (status, priority);

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null,                 -- 'general', 'dm:<id>:<id>' (ids sorted), or 'ticket:<uuid>'
  author_id text references members(user_id) on delete set null,
  body text not null,
  mentions text[] not null default '{}',
  ref_kind text,                         -- prospect, client, doc, task
  ref_id text,
  edited_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_channel on chat_messages (channel, created_at desc);
create table if not exists chat_reads (
  user_id text not null references members(user_id) on delete cascade,
  channel text not null,
  last_read_at timestamptz not null default now(),
  primary key (user_id, channel)
);

-- ---------- High-value prospect briefs (Nouran to Amir) ----------
create table if not exists prospect_briefs (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references prospects on delete cascade,
  author_id text references members(user_id) on delete set null,
  why_them text not null,                -- why this prospect is high value
  what_we_know text,
  plan text not null,                    -- what to do before contacting them
  offer text,
  est_value numeric,
  currency text not null default 'SAR',
  status text not null default 'sent' check (status in ('draft','sent','approved','changes','parked')),
  reply text,
  replied_by text references members(user_id) on delete set null,
  replied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists prospect_briefs_touch on prospect_briefs;
create trigger prospect_briefs_touch before update on prospect_briefs for each row execute function touch();

-- ---------- Activity inside HQ (shown to each person on "My activity") ----------
create table if not exists member_days (
  user_id text not null references members(user_id) on delete cascade,
  day date not null,
  active_minutes int not null default 0,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  pages int not null default 0,
  primary key (user_id, day)
);
create table if not exists ai_insights (
  id uuid primary key default gen_random_uuid(),
  scope text not null,                   -- 'team' or 'member'
  user_id text references members(user_id) on delete cascade,
  content jsonb not null,
  created_by text references members(user_id) on delete set null,
  created_at timestamptz not null default now()
);
alter table member_days add column if not exists last_beat timestamptz;
alter table member_days add column if not exists sessions int not null default 0;  -- separate stretches of use (a gap of 30+ minutes starts a new one)
create index if not exists chat_messages_mentions on chat_messages using gin (mentions);
create index if not exists prospect_briefs_status on prospect_briefs (status, created_at desc);
