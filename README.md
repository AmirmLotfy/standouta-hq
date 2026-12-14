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
