# Standouta HQ

Prospecting, outreach, team tasks, clients, quotes, contracts and quarterly money for Standouta.
Next.js 16 + Postgres (Neon project "standouta-pro", schema `hq` only) + Better Auth. Mobile-first.

## Roles
- owner (Amir): everything, private tasks, KPIs and profit shares, invites
- manager (Nouran): all team work except Amir's private tasks; reassigns prospects; projects, money entries
- member (Shahd, Osama): shared prospect pool, their own prospects, tasks and emails

## Funnel
New -> Researched -> Contacted -> Following up -> Replied -> Meeting -> Proposal -> Won / Lost / No reply.
Two more stages take a company out of outreach before any of that: Invalid (the details we hold are wrong, or the company no longer exists; the team picks which) and No need (doing well already, doesn't need our services).
Points (editable on Team): research 2, email 3, follow-up 1, call 2, reply 10, meeting 20, proposal 30, win 100, hero pick 5.

## Setup
1. `psql $DATABASE_URL -f db/001_hq.sql -f db/002_seed_templates.sql` (creates schema hq; touches nothing else)
2. `psql $DATABASE_URL -f db/003_import_app_prospects.sql` (copies app.prospects, read-only on the source)
3. `DATABASE_URL=... node scripts/import-airtable.mjs airtable_prospects_clean.json`
4. Set env vars from `.env.example` on Vercel, deploy, add hq.standouta.com.
5. Open /setup once to create the owner account, then invite the team from Team.

## Email
Zoho SMTP/IMAP with app passwords. shahd@ and osama@ are aliases in nouran@'s mailbox, so one app password sends as all three.
Follow-ups and reply tracking run from /api/cron/tick (daily cron + "Check inbox now" on Team).

## Writing to prospects
- The language is picked in the Write step on each prospect page (Arabic or English), together with the tone. Whatever is on screen in the Research step is used, saved or not, and is saved when the email is written. The company keeps that language for next time.
- New prospect pages open on each person's own default language (Settings, Emails to prospects). Research brought over from the earlier tools says nothing about language, so it doesn't count as a choice.
- Follow-ups are written in the language of the first email that actually went out. Queued follow-ups that don't match are marked `lang_fix` and rewritten by the next sync (`lib/tick.ts`), or at once with the Rewrite button on the prospect page.
- Each person's Settings: default language, tone, Arabic sign-off name and title, how they like their emails written, follow-ups ticked by default, how the prospects list opens, hiding Lost, Invalid and No need. Stored in `members.prefs` (`lib/outreach.ts`).
- Amir and Nouran set rules for every email on the Team page (`settings.writer_rules`).
- The prospects list has a To contact list (your own New and Researched companies) and a strip with this month's progress and the next company to start; each prospect page links to the next one.
