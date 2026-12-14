import { q, one } from "@/lib/db";
import { sendMail, fetchRecent, mailReady } from "@/lib/mail";
import { notify } from "@/lib/push";
import { langOf } from "@/lib/format";

/**
 * Runs every 15 minutes (Vercel cron or any scheduler with the CRON_SECRET bearer).
 * 1. Pull recent inbox mail and match replies to prospects -> stage "replied", stop follow-ups, award points.
 * 2. Send follow-ups that are due, unless the prospect replied, moved on, or is marked do-not-contact.
 * 3. Prospects whose last follow-up went out 7+ days ago with no reply -> "no_reply".
 */
export async function tick() {
  const out = { replies: 0, sent: 0, failed: 0, noReply: 0, rewritten: 0 };
  if (!(await mailReady())) return { ...out, note: "mail not configured" };

  // 1. replies
  const replyPts = (await one<{ v: number }>("select (value->>'reply')::int v from settings where key='points'"))?.v ?? 10;
  for (const m of await fetchRecent(3)) {
    if (!m.from || /@standouta\.com$|@frameless\.com\.eg$/i.test(m.from)) continue;
    const exists = await one("select 1 from emails where message_id = $1", [m.messageId]);
    if (exists) continue;
    const domain = m.from.split("@")[1];
    const p = await one<{ id: string; owner_id: string | null; stage: string; company: string }>(
      `select p.id, p.owner_id, p.stage, p.company from prospects p
       where $1 = any(p.emails) or exists (select 1 from contacts c where c.prospect_id = p.id and lower(c.email) = $1)
          or exists (select 1 from emails e where e.prospect_id = p.id and e.message_id = $3)
          or (p.domain is not null and (p.domain = $2 or $2 like '%.' || p.domain))
       order by (p.last_contacted_at is not null) desc limit 1`, [m.from, domain, m.inReplyTo ?? ""]);
    if (!p) continue;
    await q(`insert into emails (prospect_id, direction, from_addr, to_addr, subject, body, status, sent_at, message_id, in_reply_to)
             values ($1,'in',$2,$3,$4,$5,'sent',$6,$7,$8) on conflict do nothing`,
      [p.id, m.from, m.to, m.subject, m.text, m.date, m.messageId, m.inReplyTo ?? null]);
    await q("update emails set status = 'cancelled' where prospect_id = $1 and status = 'scheduled'", [p.id]);
    await q(`update prospects set last_reply_at = $2, stage = case when stage in ('new','researched','contacted','follow_up','no_reply') then 'replied' else stage end where id = $1`, [p.id, m.date]);
    if (["contacted", "follow_up", "no_reply"].includes(p.stage) && p.owner_id)
      await q("insert into activities (prospect_id, actor_id, kind, points, meta) values ($1,$2,'reply',$3,$4)", [p.id, p.owner_id, replyPts, { from: m.from }]);
    await notify([p.owner_id], "replies", { title: `${p.company} replied`, body: (m.subject || m.text || "").slice(0, 120), url: `/prospects/${p.id}`, tag: `reply-${p.id}` });
    out.replies++;
  }

  // 2a. Follow-ups queued in a different language from their first email are written again first (see db/013).
  for (const w of await q<{ id: string }>("select id from emails where status = 'scheduled' and lang_fix order by scheduled_at limit 15")) {
    try {
      const { rewriteFollowUp } = await import("@/lib/outreach");
      await rewriteFollowUp(w.id);
      out.rewritten++;
    } catch (err) { console.error("follow-up rewrite failed", w.id, err); }
  }

  // 2. due follow-ups
  const fuPts = (await one<{ v: number }>("select (value->>'follow_up_sent')::int v from settings where key='points'"))?.v ?? 1;
  const due = await q(`select e.*, m.full_name, m.user_id from emails e
      join prospects p on p.id = e.prospect_id
      left join members m on m.user_id = e.sender_id
      where e.status = 'scheduled' and e.scheduled_at <= now() and not e.lang_fix
        and p.do_not_contact is null and p.last_reply_at is null and p.stage in ('contacted','follow_up')
      order by e.scheduled_at limit 25`);
  const sentBy = new Map<string, string[]>();
  for (const e of due) {
    try {
      const id = await sendMail({ from: e.from_addr, fromName: `${e.full_name} · Standouta`, to: e.to_addr, subject: e.subject, text: e.body, inReplyTo: e.in_reply_to, rtl: langOf(e.body) === "ar" });
      await q("update emails set status = 'sent', sent_at = now(), message_id = $2 where id = $1", [e.id, id]);
      await q("update prospects set stage = 'follow_up', last_contacted_at = now() where id = $1", [e.prospect_id]);
      await q("insert into activities (prospect_id, actor_id, kind, points, meta) values ($1,$2,'follow_up_sent',$3,$4)", [e.prospect_id, e.sender_id, fuPts, { step: e.step }]);
      sentBy.set(e.sender_id, [...(sentBy.get(e.sender_id) ?? []), e.to_addr]);
      out.sent++;
    } catch (err) {
      await q("update emails set status = 'failed', error = $2 where id = $1", [e.id, String(err)]);
      await notify([e.sender_id], "followups", { title: "A follow-up didn't send", body: `To ${e.to_addr}. Open the prospect to check it.`, url: `/prospects/${e.prospect_id}` });
      out.failed++;
    }
  }
  for (const [uid, to] of sentBy)
    await notify([uid], "followups", { title: to.length === 1 ? "Follow-up sent" : `${to.length} follow-ups sent`, body: to.length === 1 ? `To ${to[0]}` : to.slice(0, 3).join(", ") + (to.length > 3 ? "…" : ""), url: "/prospects?view=mine", tag: "followups" });
  // Follow-ups for prospects that moved on are no longer needed.
  await q(`update emails e set status = 'cancelled' from prospects p where e.prospect_id = p.id and e.status = 'scheduled'
           and (p.do_not_contact is not null or p.last_reply_at is not null or p.stage not in ('contacted','follow_up'))`);

  // 3. no reply after the whole sequence
  const r = await q(`update prospects p set stage = 'no_reply' where stage in ('contacted','follow_up') and last_reply_at is null
      and last_contacted_at < now() - interval '7 days'
      and not exists (select 1 from emails e where e.prospect_id = p.id and e.status = 'scheduled') returning id`);
  out.noReply = r.length;
  return out;
}

const RIYADH = "Asia/Riyadh";
const clock = (d: Date) => d.toLocaleTimeString("en-GB", { timeZone: RIYADH, hour: "2-digit", minute: "2-digit" });

/** Meetings starting within the hour and tasks due within two hours, each reminded once. */
export async function reminders() {
  let n = 0;
  for (const e of await q<{ id: string; title: string; starts_at: Date; owner_id: string; location: string | null }>(
    `update events set reminded_at = now() where reminded_at is null and starts_at between now() and now() + interval '60 minutes'
     returning id, title, starts_at, owner_id, location`)) {
    n += await notify([e.owner_id], "meetings", { title: `${e.title} at ${clock(new Date(e.starts_at))}`, body: e.location ? `Where: ${e.location}` : "Starts within the hour.", url: "/calendar", tag: `event-${e.id}` });
  }
  for (const t of await q<{ id: string; title: string; due_at: Date; assignee_id: string }>(
    `update tasks set reminded_at = now() where reminded_at is null and status <> 'done' and due_at between now() and now() + interval '2 hours'
     returning id, title, due_at, assignee_id`)) {
    n += await notify([t.assignee_id], "tasks", { title: "Task due soon", body: `${t.title} · ${clock(new Date(t.due_at))}`, url: "/tasks", tag: `task-${t.id}` });
  }
  return n;
}

/** One morning summary per person: meetings today, tasks due, replies waiting, monthly progress. */
export async function digest() {
  const people = await q<{ user_id: string; full_name: string; monthly_contact_target: number }>("select user_id, full_name, monthly_contact_target from members where is_active");
  let n = 0;
  for (const m of people) {
    const r = await one<{ meetings: number; tasks: number; replies: number; contacted: number }>(`
      select
        (select count(*)::int from events where owner_id = $1 and (starts_at at time zone '${RIYADH}')::date = (now() at time zone '${RIYADH}')::date) meetings,
        (select count(*)::int from tasks where assignee_id = $1 and status <> 'done' and due_at < date_trunc('day', now() at time zone '${RIYADH}') at time zone '${RIYADH}' + interval '1 day') tasks,
        (select count(*)::int from prospects where owner_id = $1 and stage = 'replied') replies,
        (select count(distinct prospect_id)::int from activities where actor_id = $1 and kind = 'email_sent' and created_at >= date_trunc('month', now())) contacted`, [m.user_id]);
    if (!r) continue;
    const bits = [r.meetings && `${r.meetings} meeting${r.meetings > 1 ? "s" : ""}`, r.tasks && `${r.tasks} task${r.tasks > 1 ? "s" : ""} due`, r.replies && `${r.replies} repl${r.replies > 1 ? "ies" : "y"} to answer`].filter(Boolean);
    const progress = m.monthly_contact_target ? ` ${r.contacted}/${m.monthly_contact_target} contacted this month.` : "";
    if (!bits.length && !progress) continue;
    n += await notify([m.user_id], "digest", { title: `Morning, ${m.full_name.split(" ")[0]}`, body: (bits.length ? `Today: ${bits.join(", ")}.` : "Nothing due today.") + progress, url: "/", tag: "digest" });
  }
  return n;
}

/** Daily: overdue invoices, quotes about to expire, and approvals waiting on Amir or Nouran. Each document is flagged once a day at most. */
export async function docReminders() {
  const { notify } = await import("@/lib/push");
  const { clientWatchers, logDoc } = await import("@/lib/biz");
  const due = await q<{ id: string; kind: string; number: string; title: string; client_id: string | null; created_by: string | null; client: string | null; why: string }>(`
    select d.id, d.kind, d.number, d.title, d.client_id, d.created_by, c.name client,
      case when d.kind = 'invoice' then 'overdue' else 'expiring' end why
    from docs d left join clients c on c.id = d.client_id
    where not d.is_template and (
      (d.kind = 'invoice' and d.status in ('sent','viewed','partial') and d.due_date < current_date)
      or (d.kind = 'quote' and d.status in ('sent','viewed') and d.due_date between current_date and current_date + 2))
    and not exists (select 1 from doc_events e where e.doc_id = d.id and e.kind = 'reminder' and e.created_at > now() - interval '20 hours')`);
  for (const d of due) {
    await notify(await clientWatchers(d.client_id, [d.created_by]), "clients", {
      title: d.why === "overdue" ? `${d.number} is overdue` : `${d.number} expires soon`,
      body: `${d.client ?? "Client"}: ${d.title}${d.why === "overdue" ? ". Send a reminder or record the payment." : ". Follow up before it lapses."}`,
      url: `/docs/${d.id}`, tag: `doc-${d.id}`,
    });
    await logDoc(d.id, "reminder", null, d.why === "overdue" ? "Overdue reminder to the team" : "Expiry reminder to the team");
  }
  // Each approver hears only about documents still waiting on their own yes.
  const pending = await q<{ user_id: string; n: number }>(`select m.user_id, count(d.id)::int n from members m join docs d on d.approval_status = 'pending' and not d.is_template and not (coalesce(d.approvals, '{}') ? m.user_id)
    where m.is_active and m.role in ('owner','manager') and m.onboarded_at is not null group by m.user_id`);
  for (const p of pending) await notify([p.user_id], "clients", { title: `${p.n} document${p.n > 1 ? "s" : ""} waiting for your approval`, body: "They go to clients once you both approve.", url: "/docs?status=approval", tag: "approvals" });
  return { reminded: due.length, pending: pending.reduce((a, p) => a + p.n, 0) };
}

/** Daily: brings repeating monthly costs forward (one copy per month, on the same day) and updates the books. */
export async function financeDaily() {
  const made = await q<{ id: string }>(`
    insert into bills (bill_date, vendor_id, description, account_id, currency, amount, vat, client_id, project_id, billable, paid_on, paid_from, repeat_monthly, repeated_from, created_by)
    select d.next_date, b.vendor_id, b.description, b.account_id, b.currency, b.amount, b.vat, b.client_id, b.project_id, b.billable,
      case when b.paid_on is not null then d.next_date end, case when b.paid_on is not null then b.paid_from end, true, b.id, b.created_by
    from bills b
    cross join lateral (select least(date_trunc('month', current_date)::date + (extract(day from b.bill_date)::int - 1),
                                     (date_trunc('month', current_date) + interval '1 month - 1 day')::date) as next_date) d
    where b.repeat_monthly and date_trunc('month', b.bill_date) < date_trunc('month', current_date) and d.next_date <= current_date
      and not exists (select 1 from bills x where (x.repeated_from = b.id or x.id = b.id or x.repeated_from = b.repeated_from and b.repeated_from is not null) and date_trunc('month', x.bill_date) = date_trunc('month', current_date))
      and not exists (select 1 from bills y where y.repeated_from = b.id and y.repeat_monthly)
    returning id`);
  // Only the newest copy keeps repeating, so each series makes one bill a month.
  if (made.length) await q("update bills set repeat_monthly = false where id in (select repeated_from from bills where id = any($1))", [made.map((m) => m.id)]);
  const { syncLedger } = await import("@/lib/ledger");
  return { repeated: made.length, books: await syncLedger() };
}
