-- Queued invites can also be client-portal invites (Amir asked to invite his own address to the portal on 2026-12-12).
alter table pending_invites add column if not exists kind text not null default 'team';
alter table pending_invites add column if not exists client_name text;
alter table pending_invites add column if not exists country text;
alter table pending_invites add column if not exists language text;
alter table pending_invites drop constraint if exists pending_invites_role_check;
alter table pending_invites alter column role drop not null;
alter table pending_invites drop constraint if exists pending_invites_email_key;
create unique index if not exists pending_invites_email_kind on pending_invites (email, kind);
insert into pending_invites (email, full_name, kind, client_name, country, language)
values ('hello@frameless.com.eg', 'Amir Lotfy', 'portal', 'Frameless', 'EG', 'en')
on conflict (email, kind) do nothing;
