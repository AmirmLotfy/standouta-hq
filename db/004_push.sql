-- Installable app: push subscriptions and per-person notification choices.
set search_path to hq, public;

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references members(user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz
);
create index if not exists push_subscriptions_user on push_subscriptions (user_id);

alter table members add column if not exists notify jsonb not null
  default '{"replies":true,"tasks":true,"meetings":true,"followups":true,"wins":true,"digest":true}';
alter table events add column if not exists reminded_at timestamptz;
alter table tasks add column if not exists reminded_at timestamptz;
