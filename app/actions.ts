"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe, isLead, type Me } from "@/lib/me";
import { q, one, pool } from "@/lib/db";
import { auth } from "@/lib/auth";
import { generateEmail } from "@/lib/ai";
import { briefFor, prefsOf, prefsFor, rewriteFollowUp, type Lang, type Tone, type OutreachPrefs } from "@/lib/outreach";
import { langOf } from "@/lib/format";
import { sendMail } from "@/lib/mail";
import { notify, type NotifyKind } from "@/lib/push";
import { getConfig } from "@/lib/secrets";
import { inviteSomeone } from "@/lib/invite";
import { CHECKS, STAGES, INVALID_REASONS, OUT_OF_FUNNEL, type Stage } from "@/lib/types";

const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" && v.trim() ? v.trim() : null; };
const list = (v: string | null) => (v ? v.split(/[,\n;]+/).map((x) => x.trim()).filter(Boolean) : []);
const domainOf = (u: string | null) => (u ? u.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0].toLowerCase() : null);
const STAGE_KEYS = STAGES.map((x) => x.key);

async function points(key: string) {
  const r = await one<{ v: number }>("select (value->>$1)::int as v from settings where key = 'points'", [key]);
  return r?.v ?? 0;
}
async function log(prospectId: string | null, actor: string, kind: string, pts = 0, meta: object = {}) {
  await q("insert into activities (prospect_id, actor_id, kind, points, meta) values ($1,$2,$3,$4,$5)", [prospectId, actor, kind, pts, meta]);
}
/** Nouran (and Amir) hand out prospects; Shahd and Osama work only the ones given to them, so their work never overlaps. */
async function canEditProspect(me: Me, id: string) {
  if (isLead(me.role)) return true;
  const p = await one<{ owner_id: string | null }>("select owner_id from prospects where id = $1", [id]);
  return !!p && p.owner_id === me.user_id;
}
async function mustEdit(me: Me, id: string) {
  if (!(await canEditProspect(me, id))) throw new Error("This prospect belongs to someone else. Ask Nouran to move it to you.");
}
const back = (id?: string | null) => { revalidatePath("/"); revalidatePath("/prospects"); if (id) revalidatePath(`/prospects/${id}`); };

// ---------- Prospects ----------
export async function addProspect(f: FormData) {
  const me = await getMe();
  const website = s(f, "website");
  const domain = domainOf(website);
  if (domain) {
    const dup = await one<{ id: string }>("select id from prospects where domain = $1", [domain]);
    if (dup) redirect(`/prospects/${dup.id}?dup=1`);
  }
  const row = await one<{ id: string }>(
    `insert into prospects (company, website, domain, industry, city, country, linkedin, socials, emails, phones, owner_id, created_by, source)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'manual') returning id`,
    [s(f, "company"), website, domain, s(f, "industry"), s(f, "city"), s(f, "country") ?? "SA", s(f, "linkedin"), list(s(f, "socials")),
     list(s(f, "emails")).map((e) => e.toLowerCase()), list(s(f, "phones")), f.get("claim") || !isLead(me.role) ? me.user_id : null, me.user_id],
  );
  redirect(`/prospects/${row!.id}`);
}

export async function claimProspect(id: string) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Nouran assigns prospects. Ask her for this one.");
  await q("update prospects set owner_id = $2 where id = $1 and owner_id is null", [id, me.user_id]);
  back(id);
}

export async function assignProspect(id: string, owner: string | null) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Nouran (or Amir) assigns prospects.");
  const p = await one<{ company: string }>("update prospects set owner_id = $2 where id = $1 returning company", [id, owner || null]);
  if (p && owner && owner !== me.user_id)
    await notify([owner], "tasks", { title: "New prospect for you", body: `${me.full_name} gave you ${p.company}.`, url: `/prospects/${id}`, tag: `prospect-${id}` });
  back(id);
}

/** `reason` is the free-text note for Lost, or which kind of Invalid it is (wrong_data or closed). */
export async function setStage(id: string, stage: Stage, reason?: string): Promise<Result> {
  try { await setStageInner(id, stage, reason); return { ok: true, data: undefined }; } catch (e) { return fail(e); }
}
async function setStageInner(id: string, stage: Stage, reason?: string) {
  const me = await getMe();
  await mustEdit(me, id);
  if (!STAGE_KEYS.includes(stage)) throw new Error("Unknown stage");
  const invalidReason = stage === "invalid" ? INVALID_REASONS.find((x) => x.key === reason)?.key ?? null : null;
  if (stage === "invalid" && !invalidReason) throw new Error("Pick why it's invalid: wrong details, or the company no longer exists.");
  const prev = await one<{ stage: Stage; invalid_reason: string | null }>("select stage, invalid_reason from prospects where id = $1", [id]);
  await q("update prospects set stage = $2, lost_reason = $3, invalid_reason = $5, owner_id = coalesce(owner_id, $4) where id = $1",
    [id, stage, stage === "lost" ? reason ?? null : null, me.user_id, invalidReason]);
  if (["won", "lost", "no_reply", "replied", "meeting", "proposal", "invalid", "no_need"].includes(stage))
    await q("update emails set status = 'cancelled' where prospect_id = $1 and status = 'scheduled'", [id]);
  if (prev?.stage !== stage || (stage === "invalid" && prev?.invalid_reason !== invalidReason)) {
    const k = ({ researched: "researched", meeting: "meeting", proposal: "proposal", won: "won" } as Record<string, string>)[stage];
    await log(id, me.user_id, k ?? "stage", k ? await points(k) : 0, { from: prev?.stage, to: stage, ...(invalidReason ? { reason: invalidReason } : {}) });
  }
  back(id);
}

export async function toggleHero(id: string, on: boolean, idea?: string) {
  const me = await getMe();
  await mustEdit(me, id);
  await q("update prospects set is_hero = $2, hero_idea = $3 where id = $1", [id, on, idea ?? null]);
  if (on) await log(id, me.user_id, "hero_picked", await points("hero_picked"));
  back(id);
}

export async function updateDeal(id: string, f: FormData) {
  const me = await getMe();
  await mustEdit(me, id);
  await q("update prospects set deal_value = $2, currency = $3, next_action_at = $4 where id = $1",
    [id, Number(s(f, "deal_value") ?? 0) || null, s(f, "currency") ?? "SAR", s(f, "next_action_at") ? new Date(s(f, "next_action_at")!).toISOString() : null]);
  back(id);
}

export async function updateProspectInfo(id: string, f: FormData) {
  const me = await getMe();
  await mustEdit(me, id);
  const website = s(f, "website");
  await q(`update prospects set company = coalesce($2, company), website = $3, domain = coalesce($4, domain), industry = $5, city = $6, country = $7,
           linkedin = $8, socials = $9, emails = $10, phones = $11, whatsapp = $12 where id = $1`,
    [id, s(f, "company"), website, domainOf(website), s(f, "industry"), s(f, "city"), s(f, "country"), s(f, "linkedin"),
     list(s(f, "socials")), list(s(f, "emails")).map((e) => e.toLowerCase()), list(s(f, "phones")), s(f, "whatsapp")]);
  back(id);
}

export async function markDoNotContact(id: string, reason: string) {
  const me = await getMe();
  await mustEdit(me, id);
  await q("update prospects set do_not_contact = $2, stage = case when $2 is null then stage else 'lost' end where id = $1", [id, reason || null]);
  await q("update emails set status = 'cancelled' where prospect_id = $1 and status = 'scheduled'", [id]);
  back(id);
}

export async function addContact(prospectId: string, f: FormData) {
  const me = await getMe();
  await mustEdit(me, prospectId);
  await q("insert into contacts (prospect_id, name, title, email, phone, linkedin, is_primary) values ($1,$2,$3,$4,$5,$6,$7)",
    [prospectId, s(f, "name") ?? "Unknown", s(f, "title"), s(f, "email")?.toLowerCase() ?? null, s(f, "phone"), s(f, "linkedin"), !!f.get("is_primary")]);
  back(prospectId);
}

export type ResearchInput = { checks: Record<string, boolean>; notes: string; offers: string[] };
/** Saves what the researcher found. The language is the one picked in the Write step, kept with the research so the page opens on it next time. */
async function writeResearch(me: Me, prospectId: string, r: ResearchInput | null, language: Lang | null) {
  const checks = r ? Object.fromEntries(CHECKS.map((c) => [c.key, r.checks?.[c.key] === true])) : null;
  const offers = r ? (r.offers ?? []).map(String).slice(0, 20) : null;
  const notes = r ? (r.notes ?? "").trim().slice(0, 5000) || null : null;
  await q(`insert into research (prospect_id, checks, notes, opportunities, language, updated_by, updated_at)
           values ($1, coalesce($2, '{}'::jsonb), $3, coalesce($4, '{}'::text[]), coalesce($5, (select coalesce(prefs->>'email_language', 'ar') from members where user_id = $6)), $6, now())
           on conflict (prospect_id) do update set
             checks = coalesce($2, research.checks), notes = case when $7 then $3 else research.notes end,
             opportunities = coalesce($4, research.opportunities), language = coalesce($5, research.language),
             updated_by = excluded.updated_by, updated_at = now()`,
    [prospectId, checks, notes, offers, language, me.user_id, !!r]);
  if (!r) return;
  const p = await one<{ stage: Stage }>("update prospects set owner_id = coalesce(owner_id, $2) where id = $1 returning stage", [prospectId, me.user_id]);
  if (p?.stage === "new") {
    await q("update prospects set stage = 'researched' where id = $1", [prospectId]);
    await log(prospectId, me.user_id, "researched", await points("researched"));
  }
}
export async function saveResearch(prospectId: string, r: ResearchInput, language?: Lang): Promise<Result> {
  try {
    const me = await getMe();
    await mustEdit(me, prospectId);
    await writeResearch(me, prospectId, r, language === "ar" || language === "en" ? language : null);
    back(prospectId);
    return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}

// ---------- Email ----------
const senderOf = async (me: Me) => ({ user_id: me.user_id, full_name: me.full_name, title: me.title, prefs: await prefsFor(me.user_id) });

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const fail = (e: unknown): { ok: false; error: string } => {
  const m = e instanceof Error ? e.message : String(e);
  if (/api[_ -]?key|authentication|401|x-api-key/i.test(m)) return { ok: false, error: "The email writer isn't connected yet. Amir needs to add the Claude API key on the Connections page." };
  if (/EAUTH|Invalid login|535/i.test(m)) return { ok: false, error: "Zoho refused the mailbox login. The app password needs checking." };
  return { ok: false, error: m.length < 200 ? m : "Something went wrong. Try again in a minute." };
};

export type DraftInput = { language: Lang; tone?: Tone; extra?: string; research?: ResearchInput };
/** Writes the first email in the language picked on the page. Unsaved research on the page is saved first, so the email uses what's on screen. */
export async function draftEmail(prospectId: string, o: DraftInput): Promise<Result<{ subject: string; body: string; model: string; language: Lang }>> {
  try {
    const me = await getMe();
    await mustEdit(me, prospectId);
    if (!(await getConfig()).anthropicKey) return { ok: false, error: "The email writer isn't connected yet. Amir needs to add the Claude API key on the Connections page." };
    const language: Lang = o.language === "en" ? "en" : "ar";
    const tone: Tone | undefined = o.tone && ["warm", "direct", "bold"].includes(o.tone) ? o.tone : undefined;
    await writeResearch(me, prospectId, o.research ?? null, language);
    const { brief } = await briefFor(await senderOf(me), prospectId, { kind: "first", language, tone, extra: o.extra?.trim() || null });
    const out = await generateEmail(brief);
    back(prospectId);
    return { ok: true, data: { ...out, language } };
  } catch (e) { return fail(e); }
}

type FirstEmail = { to: string; cc?: string; subject: string; body: string; model?: string; autoFollowUp: boolean; tone?: Tone };
export async function sendFirstEmail(prospectId: string, payload: FirstEmail): Promise<Result<{ language: Lang; followUps: number }>> {
  try { return { ok: true, data: await sendFirstEmailInner(prospectId, payload) }; } catch (e) { return fail(e); }
}
async function sendFirstEmailInner(prospectId: string, payload: FirstEmail) {
  const me = await getMe();
  if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(payload.to.trim())) throw new Error("Use one email address in the To field.");
  if (payload.cc && payload.cc.split(/[,;]/).some((x) => x.trim() && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x.trim()))) throw new Error("Check the Cc address.");
  await mustEdit(me, prospectId);
  const p = await one<{ do_not_contact: string | null }>("select do_not_contact from prospects where id = $1", [prospectId]);
  if (!p) throw new Error("Prospect not found");
  if (p.do_not_contact) throw new Error(`This company is marked ${p.do_not_contact}. Nothing was sent.`);
  // Follow-ups and the text direction go by the email actually being sent, whatever was picked before.
  const language = langOf(`${payload.subject}\n${payload.body}`);
  const from = me.send_as ?? me.email;
  const now = new Date();
  let messageId: string;
  try {
    messageId = await sendMail({ from, fromName: `${me.full_name} · Standouta`, to: payload.to, cc: payload.cc, subject: payload.subject, text: payload.body, rtl: language === "ar" });
  } catch (e) {
    await q("insert into emails (prospect_id, sender_id, from_addr, to_addr, subject, body, status, error, ai_model) values ($1,$2,$3,$4,$5,$6,'failed',$7,$8)",
      [prospectId, me.user_id, from, payload.to, payload.subject, payload.body, String(e), payload.model ?? null]);
    throw e;
  }
  await q(`insert into emails (prospect_id, sender_id, from_addr, to_addr, cc, subject, body, status, sent_at, message_id, ai_model, step)
           values ($1,$2,$3,$4,$5,$6,$7,'sent',$8,$9,$10,0)`,
    [prospectId, me.user_id, from, payload.to, payload.cc ?? null, payload.subject, payload.body, now, messageId, payload.model ?? null]);
  await q(`update prospects set stage = case when stage in ('new','researched') then 'contacted' else stage end, last_contacted_at = $2,
           owner_id = coalesce(owner_id, $3) where id = $1`, [prospectId, now, me.user_id]);
  await log(prospectId, me.user_id, "email_sent", await points("email_sent"), { to: payload.to, language });
  await q("update emails set status = 'cancelled' where prospect_id = $1 and status = 'draft' and ai_model like 'earlier-app:%'", [prospectId]);
  await writeResearch(me, prospectId, null, language);

  let followUps = 0;
  if (payload.autoFollowUp && (await getConfig()).anthropicKey) {
    const cfg = await one<{ value: number[] }>("select value from settings where key = 'follow_up_days'");
    const days = cfg?.value?.length ? cfg.value : [3, 7, 14];
    const sender = await senderOf(me);
    const subject = /^re:/i.test(payload.subject) ? payload.subject : `Re: ${payload.subject}`;
    let prev = { subject: payload.subject, body: payload.body };
    for (const [i, d] of days.entries()) {
      const { brief } = await briefFor(sender, prospectId, { kind: "follow_up", step: i + 1, language, tone: payload.tone, previousEmail: prev });
      const fu = await generateEmail(brief);
      await q(`insert into emails (prospect_id, sender_id, from_addr, to_addr, cc, subject, body, status, scheduled_at, in_reply_to, step, ai_model)
               values ($1,$2,$3,$4,$5,$6,$7,'scheduled',$8,$9,$10,$11)`,
        [prospectId, me.user_id, from, payload.to, null, subject, fu.body, new Date(now.getTime() + d * 864e5), messageId, i + 1, fu.model]);
      prev = { subject, body: fu.body };
      followUps++;
    }
  }
  back(prospectId);
  return { language, followUps };
}

/** Writes a queued follow-up again in the language of the first email. */
export async function rewriteQueuedFollowUp(emailId: string): Promise<Result<{ body: string; language: Lang }>> {
  try {
    const me = await getMe();
    const e = await one<{ prospect_id: string; sender_id: string | null }>("select prospect_id, sender_id from emails where id = $1", [emailId]);
    if (!e || (!isLead(me.role) && e.sender_id !== me.user_id)) throw new Error("This follow-up isn't yours to change.");
    const r = await rewriteFollowUp(emailId);
    back(e.prospect_id);
    return { ok: true, data: r };
  } catch (e) { return fail(e); }
}

export async function updateScheduled(emailId: string, f: FormData) {
  const me = await getMe();
  const e = await one<{ prospect_id: string; sender_id: string }>("select prospect_id, sender_id from emails where id = $1", [emailId]);
  if (!e || (!isLead(me.role) && e.sender_id !== me.user_id)) throw new Error("Not your email");
  if (s(f, "action") === "cancel") await q("update emails set status = 'cancelled' where id = $1 and status = 'scheduled'", [emailId]);
  else await q("update emails set subject = $2, body = $3, scheduled_at = coalesce($4, scheduled_at), lang_fix = false where id = $1 and status = 'scheduled'",
    [emailId, s(f, "subject"), s(f, "body"), s(f, "scheduled_at") ? new Date(s(f, "scheduled_at")!) : null]);
  back(e.prospect_id);
}

export async function logCall(prospectId: string, f: FormData) {
  const me = await getMe();
  await mustEdit(me, prospectId);
  const outcome = s(f, "outcome");
  await log(prospectId, me.user_id, "call", await points("call"), { outcome, note: s(f, "note") });
  await q("update prospects set last_contacted_at = now(), owner_id = coalesce(owner_id, $2), stage = case when stage in ('new','researched') then 'contacted' else stage end where id = $1", [prospectId, me.user_id]);
  if (outcome === "interested") {
    await q("update prospects set stage = 'replied', last_reply_at = now() where id = $1 and stage in ('new','researched','contacted','follow_up','no_reply')", [prospectId]);
    await log(prospectId, me.user_id, "reply", await points("reply"), { via: "call" });
  }
  back(prospectId);
}

// ---------- Notes ----------
export type Note = { id: string; body: string; pinned: boolean; author_id: string | null; author_name: string | null; author_color: string | null; created_at: string; updated_at: string };
const NOTE_SQL = `select n.id, n.body, n.pinned, n.author_id, m.full_name author_name, m.color author_color, n.created_at, n.updated_at
  from notes n left join members m on m.user_id = n.author_id`;
export async function listNotes(prospectId: string): Promise<Note[]> {
  await getMe();
  return q<Note>(`${NOTE_SQL} where n.prospect_id = $1 order by n.pinned desc, n.created_at desc`, [prospectId]);
}
export async function addNote(prospectId: string, body: string): Promise<Result<Note>> {
  try {
    const me = await getMe();
    const text = body.trim();
    if (!text) return { ok: false, error: "Write something first." };
    const r = await one<{ id: string }>("insert into notes (prospect_id, author_id, body) values ($1,$2,$3) returning id", [prospectId, me.user_id, text.slice(0, 5000)]);
    await q("update prospects set updated_at = now() where id = $1", [prospectId]);
    const n = await one<Note>(`${NOTE_SQL} where n.id = $1`, [r!.id]);
    back(prospectId);
    return { ok: true, data: n! };
  } catch (e) { return fail(e); }
}
async function mustOwnNote(me: Me, id: string) {
  const n = await one<{ author_id: string; prospect_id: string }>("select author_id, prospect_id from notes where id = $1", [id]);
  if (!n) throw new Error("That note is gone.");
  if (n.author_id !== me.user_id && !isLead(me.role)) throw new Error("Only the writer, Nouran or Amir can change this note.");
  return n;
}
export async function updateNote(id: string, body: string): Promise<Result> {
  try {
    const me = await getMe(); const n = await mustOwnNote(me, id);
    await q("update notes set body = $2, updated_at = now() where id = $1", [id, body.trim().slice(0, 5000)]);
    back(n.prospect_id); return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}
export async function deleteNote(id: string): Promise<Result> {
  try {
    const me = await getMe(); const n = await mustOwnNote(me, id);
    await q("delete from notes where id = $1", [id]);
    back(n.prospect_id); return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}
export async function pinNote(id: string, pinned: boolean): Promise<Result> {
  try {
    await getMe();
    const n = await one<{ prospect_id: string }>("update notes set pinned = $2 where id = $1 returning prospect_id", [id, pinned]);
    if (n) back(n.prospect_id);
    return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}

// ---------- Tasks & calendar ----------
export async function addTask(f: FormData) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran add tasks.");
  const assignee = s(f, "assignee_id") ?? me.user_id;
  await q(`insert into tasks (title, notes, assignee_id, due_at, prospect_id, project_id, priority, is_private, created_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [s(f, "title"), s(f, "notes"), assignee, s(f, "due_at") ? new Date(s(f, "due_at")!) : null, s(f, "prospect_id"), s(f, "project_id"),
     Number(s(f, "priority") ?? 3), me.role === "owner" && f.get("is_private") === "on", me.user_id]);
  if (assignee !== me.user_id)
    await notify([assignee], "tasks", { title: `New task from ${me.full_name.split(" ")[0]}`, body: s(f, "title")!, url: "/tasks" });
  revalidatePath("/tasks"); revalidatePath("/");
  const b = s(f, "back"); if (b) revalidatePath(b);
}
export async function setTaskStatus(id: string, status: "todo" | "doing" | "review" | "done") {
  const me = await getMe();
  const t = await one<{ assignee_id: string; created_by: string; is_private: boolean }>("select assignee_id, created_by, is_private from tasks where id = $1", [id]);
  if (!t) return;
  const ok = me.role === "owner" || (!t.is_private && (isLead(me.role) || t.assignee_id === me.user_id));
  if (!ok) throw new Error("Not your task");
  await q("update tasks set status = $2, done_at = case when $2 = 'done' then now() else null end where id = $1", [id, status]);
  revalidatePath("/tasks"); revalidatePath("/"); revalidatePath("/clients");
}
export async function addEvent(f: FormData) {
  const me = await getMe();
  const starts = new Date(s(f, "starts_at")!);
  const pid = s(f, "prospect_id");
  await q("insert into events (title, kind, starts_at, ends_at, location, prospect_id, project_id, owner_id) values ($1,$2,$3,$4,$5,$6,$7,$8)",
    [s(f, "title"), s(f, "kind") ?? "meeting", starts, new Date(starts.getTime() + Number(s(f, "minutes") ?? 30) * 6e4), s(f, "location"), pid, s(f, "project_id"), me.user_id]);
  if (pid && (s(f, "kind") ?? "meeting") === "meeting") {
    const r = await one("update prospects set stage = 'meeting' where id = $1 and stage in ('new','researched','contacted','follow_up','replied','no_reply') returning id", [pid]);
    if (r) { await log(pid, me.user_id, "meeting", await points("meeting")); await q("update emails set status='cancelled' where prospect_id=$1 and status='scheduled'", [pid]); }
    const leads = await q<{ user_id: string }>("select user_id from members where role in ('owner','manager') and is_active and user_id <> $1", [me.user_id]);
    await notify(leads.map((l) => l.user_id), "meetings", { title: `${me.full_name.split(" ")[0]} booked a meeting`, body: `${s(f, "title")} · ${starts.toLocaleString("en-GB", { timeZone: "Asia/Riyadh", weekday: "short", hour: "2-digit", minute: "2-digit" })}`, url: "/calendar" });
    back(pid);
  }
  revalidatePath("/calendar"); revalidatePath("/");
}

// ---------- Clients & projects ----------
export async function addProject(f: FormData) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran open projects.");
  await q(`insert into projects (name, prospect_id, services, account_manager_id, starts_on, due_on, value, currency) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [s(f, "name"), s(f, "prospect_id"), f.getAll("services").map(String), s(f, "account_manager_id"), s(f, "starts_on"), s(f, "due_on"), Number(s(f, "value") ?? 0) || null, s(f, "currency") ?? "SAR"]);
  revalidatePath("/clients");
}
export async function setProjectStatus(id: string, status: string) {
  const me = await getMe();
  const p = await one<{ account_manager_id: string }>("select account_manager_id from projects where id = $1", [id]);
  if (!isLead(me.role) && p?.account_manager_id !== me.user_id) throw new Error("Not your project");
  await q("update projects set status = $2 where id = $1", [id, status]);
  revalidatePath("/clients");
}

// ---------- Money ----------
export async function saveQuarter(f: FormData) {
  const me = await getMe();
  if (me.role !== "owner") throw new Error("Only Amir edits KPIs and profit shares.");
  const shares = [...f.entries()].filter(([k]) => k.startsWith("share_")).map(([k, v]) => ({ id: k.slice(6), pct: Number(v) || 0 }));
  const total = shares.reduce((a, x) => a + x.pct, 0);
  if (total > 100) throw new Error(`Shares add up to ${total}%. Keep them at 100% or less.`);
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await c.query(`insert into kpi_quarters (year, quarter, currency, revenue_target, profit_target, deals_target, notes) values ($1,$2,$3,$4,$5,$6,$7)
      on conflict (year, quarter) do update set currency=excluded.currency, revenue_target=excluded.revenue_target, profit_target=excluded.profit_target,
      deals_target=excluded.deals_target, notes=excluded.notes returning id`,
      [Number(s(f, "year")), Number(s(f, "quarter")), s(f, "currency") ?? "SAR", Number(s(f, "revenue_target") ?? 0), Number(s(f, "profit_target") ?? 0), Number(s(f, "deals_target") ?? 0), s(f, "notes")]);
    const qid = r.rows[0].id;
    await c.query("delete from profit_shares where quarter_id = $1", [qid]);
    for (const x of shares) await c.query("insert into profit_shares (quarter_id, member_id, pct) values ($1,$2,$3)", [qid, x.id, x.pct]);
    await c.query("commit");
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
  revalidatePath("/money");
}
export async function addMoney(f: FormData) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran record money.");
  await q("insert into money_entries (kind, amount, currency, occurred_on, project_id, note, created_by) values ($1,$2,$3,coalesce($4::date, current_date),$5,$6,$7)",
    [s(f, "kind"), Number(s(f, "amount")), s(f, "currency") ?? "SAR", s(f, "occurred_on"), s(f, "project_id"), s(f, "note"), me.user_id]);
  revalidatePath("/money");
}

// ---------- Team ----------
export async function inviteMember(f: FormData) {
  const me = await getMe();
  if (me.role !== "owner") throw new Error("Only Amir adds people.");
  const email = s(f, "email")!.toLowerCase();
  const role = s(f, "role") === "manager" ? "manager" : "member";
  await inviteSomeone({ email, name: s(f, "full_name") ?? email.split("@")[0], role, title: s(f, "title") });
  revalidatePath("/team");
}
export async function updateMember(id: string, f: FormData) {
  const me = await getMe();
  if (me.role !== "owner" && me.user_id !== id) throw new Error("Not allowed");
  await q("update members set full_name = coalesce($2, full_name), title = $3, send_as = coalesce($4, send_as), signature = $5 where user_id = $1",
    [id, s(f, "full_name"), s(f, "title"), s(f, "send_as"), s(f, "signature")]);
  if (me.role === "owner" && me.user_id !== id)
    await q("update members set role = $2, monthly_contact_target = $3, is_active = $4 where user_id = $1",
      [id, s(f, "role") ?? "member", Number(s(f, "monthly_contact_target") ?? 50), f.get("is_active") === "on"]);
  else if (me.role === "owner") await q("update members set monthly_contact_target = $2 where user_id = $1", [id, Number(s(f, "monthly_contact_target") ?? 0)]);
  revalidatePath("/team");
}
export async function saveSettings(f: FormData) {
  const me = await getMe();
  if (me.role !== "owner") throw new Error("Only Amir edits targets and points.");
  const pts = Object.fromEntries([...f.entries()].filter(([k]) => k.startsWith("pt_")).map(([k, v]) => [k.slice(3), Number(v) || 0]));
  await q("insert into settings (key, value) values ('targets', $1), ('points', $2), ('follow_up_days', $3) on conflict (key) do update set value = excluded.value",
    [{ team_contacts_per_month: Number(s(f, "team_contacts_per_month") ?? 100), hero_proposals_per_month: Number(s(f, "hero_proposals_per_month") ?? 5) },
     pts, JSON.stringify(list(s(f, "follow_up_days")).map(Number).filter((n) => n > 0))]);
  revalidatePath("/team"); revalidatePath("/");
}

export async function runTickNow(): Promise<Result<{ replies: number; sent: number; failed: number; noReply: number; note?: string }>> {
  try {
    await getMe();
    const { tick } = await import("@/lib/tick");
    const r = await tick();
    revalidatePath("/"); revalidatePath("/prospects");
    return { ok: true, data: r };
  } catch (e) { return fail(e); }
}

// ---------- App & notifications ----------
export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, device: string): Promise<Result> {
  try {
    const me = await getMe();
    if (!/^https:\/\//.test(sub.endpoint)) return { ok: false, error: "That device gave an address I can't use." };
    await q(`insert into push_subscriptions (user_id, endpoint, p256dh, auth, device) values ($1,$2,$3,$4,$5)
             on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, device = excluded.device`,
      [me.user_id, sub.endpoint, sub.keys.p256dh, sub.keys.auth, device.slice(0, 80)]);
    return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}
export async function removePushSubscription(endpoint: string) {
  const me = await getMe();
  await q("delete from push_subscriptions where endpoint = $1 and user_id = $2", [endpoint, me.user_id]);
}
export async function sendTestPush(): Promise<Result<number>> {
  try {
    const me = await getMe();
    const n = await notify([me.user_id], "digest", { title: "Notifications are on", body: "This is how replies, tasks and meetings will reach you.", url: "/settings" });
    return n ? { ok: true, data: n } : { ok: false, error: "Nothing was delivered. Turn notifications on for this device first, or turn on the daily summary." };
  } catch (e) { return fail(e); }
}
export async function saveNotifyPrefs(prefs: Partial<Record<NotifyKind, boolean>>) {
  const me = await getMe();
  const keys: NotifyKind[] = ["replies", "tasks", "meetings", "followups", "wins", "digest", "clients", "chat"];
  const clean = Object.fromEntries(keys.map((k) => [k, prefs[k] !== false]));
  await q("update members set notify = $2 where user_id = $1", [me.user_id, clean]);
  revalidatePath("/settings");
}

/** Each person's own settings for emails to prospects and for the prospects list. */
export async function saveMyPrefs(prefs: Partial<OutreachPrefs>): Promise<Result<OutreachPrefs>> {
  try {
    const me = await getMe();
    const cur = await prefsFor(me.user_id);
    const next = prefsOf({ ...cur, ...prefs });
    await q("update members set prefs = coalesce(prefs, '{}'::jsonb) || $2::jsonb where user_id = $1", [me.user_id, JSON.stringify(next)]);
    revalidatePath("/settings"); revalidatePath("/prospects");
    return { ok: true, data: next };
  } catch (e) { return fail(e); }
}
/** Rules the writer follows in every email from the team, set by Amir or Nouran. */
export async function saveWriterRules(rules: string): Promise<Result> {
  try {
    const me = await getMe();
    if (!isLead(me.role)) throw new Error("Only Amir or Nouran set the team's email rules.");
    await q("insert into settings (key, value) values ('writer_rules', $1::jsonb) on conflict (key) do update set value = excluded.value", [JSON.stringify(rules.trim().slice(0, 1500))]);
    revalidatePath("/team"); revalidatePath("/settings");
    return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}

// ---------- Connections (owner only) ----------
const DC: Record<string, { smtp: string; imap: string }> = {
  com: { smtp: "smtppro.zoho.com", imap: "imappro.zoho.com" }, eu: { smtp: "smtppro.zoho.eu", imap: "imappro.zoho.eu" },
  in: { smtp: "smtppro.zoho.in", imap: "imappro.zoho.in" }, "com.au": { smtp: "smtppro.zoho.com.au", imap: "imappro.zoho.com.au" },
  jp: { smtp: "smtppro.zoho.jp", imap: "imappro.zoho.jp" }, sa: { smtp: "smtppro.zoho.sa", imap: "imappro.zoho.sa" },
  ca: { smtp: "smtppro.zohocloud.ca", imap: "imappro.zohocloud.ca" },
};
async function mustOwner() {
  const me = await getMe();
  if (me.role !== "owner") throw new Error("Only Amir can change connections.");
  return me;
}
export async function saveConnections(f: FormData): Promise<Result<string>> {
  try {
    const me = await mustOwner();
    const { saveSecret } = await import("@/lib/secrets");
    const cur = (await one<{ value: Record<string, string> }>("select value from settings where key = 'connections'"))?.value ?? {};
    const next = { ...cur };
    for (const who of ["team", "owner"] as const) {
      const user = s(f, `${who}_user`)?.toLowerCase();
      if (user !== undefined && user !== null) {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user)) return { ok: false, error: `That mailbox address doesn't look right: ${user}` };
        next[`${who}_user`] = user;
      }
      const dc = DC[s(f, `${who}_dc`) ?? ""];
      if (dc) { next[`${who}_dc`] = s(f, `${who}_dc`)!; next[`${who}_smtp`] = dc.smtp; next[`${who}_imap`] = dc.imap; }
    }
    await q("insert into settings (key, value) values ('connections', $1) on conflict (key) do update set value = excluded.value", [next]);
    const saved: string[] = [];
    const key = s(f, "anthropic_key");
    if (key) {
      if (!/^sk-ant-/.test(key)) return { ok: false, error: "That doesn't look like a Claude API key. It starts with sk-ant-." };
      await saveSecret("ANTHROPIC_API_KEY", key, me.user_id); saved.push("Claude key");
    }
    const tp = s(f, "team_pass"); if (tp) { await saveSecret("ZOHO_TEAM_APP_PASSWORD", tp.replace(/\s+/g, ""), me.user_id); saved.push("team mailbox password"); }
    const op = s(f, "owner_pass"); if (op) { await saveSecret("ZOHO_OWNER_APP_PASSWORD", op.replace(/\s+/g, ""), me.user_id); saved.push("your mailbox password"); }
    revalidatePath("/connections");
    return { ok: true, data: saved.length ? `Saved the ${saved.join(", ")}.` : "Saved." };
  } catch (e) { return fail(e); }
}
export async function removeConnection(name: "ANTHROPIC_API_KEY" | "ZOHO_TEAM_APP_PASSWORD" | "ZOHO_OWNER_APP_PASSWORD") {
  await mustOwner();
  const { clearSecret } = await import("@/lib/secrets");
  await clearSecret(name);
  revalidatePath("/connections");
}
export async function testConnection(which: "claude" | "team" | "owner"): Promise<Result<string>> {
  try {
    await mustOwner();
    const c = await getConfig();
    if (which === "claude") {
      if (!c.anthropicKey) return { ok: false, error: "No Claude key saved yet." };
      const { testClaude } = await import("@/lib/ai");
      try { await testClaude(c.anthropicKey); return { ok: true, data: "Claude answered. The email writer is ready." }; }
      catch (e) {
        const m = String(e);
        if (/401|authentication|invalid x-api-key/i.test(m)) return { ok: false, error: "Claude refused the key. Check that you copied all of it." };
        if (/credit|billing|balance/i.test(m)) return { ok: false, error: "The key works, but the Claude account has no credit. Add credit under Billing in the Claude Console." };
        return { ok: false, error: `Claude didn't answer: ${m.slice(0, 140)}` };
      }
    }
    const box = which === "team" ? c.team : c.owner;
    if (!box) return { ok: false, error: "Add the mailbox address and its app password first." };
    const { testMailbox } = await import("@/lib/mail");
    const r = await testMailbox(box);
    const ok = r.every((x) => x.endsWith("works."));
    return ok ? { ok: true, data: r.join(" ") } : { ok: false, error: r.join(" ") };
  } catch (e) { return fail(e); }
}

// ---------- Prospects workspace: bulk changes and saved views ----------
export async function bulkProspects(ids: string[], change: { stage?: Stage; reason?: string; owner?: string | null; claim?: boolean; tag?: string }): Promise<Result<number>> {
  try {
    const me = await getMe();
    if (!ids.length) return { ok: true, data: 0 };
    if (ids.length > 500) return { ok: false, error: "Pick 500 or fewer at a time." };
    let n = 0;
    if (change.owner !== undefined) {
      if (!isLead(me.role)) return { ok: false, error: "Only Amir or Nouran can hand prospects to someone." };
      const r = await q("update prospects set owner_id = $2 where id = any($1::uuid[]) returning id", [ids, change.owner || null]);
      n = r.length;
      if (change.owner && change.owner !== me.user_id && n)
        await notify([change.owner], "tasks", { title: `${n} prospect${n > 1 ? "s" : ""} for you`, body: `${me.full_name.split(" ")[0]} gave you ${n} compan${n > 1 ? "ies" : "y"}.`, url: "/prospects?scope=mine" });
    }
    if (change.claim) {
      if (!isLead(me.role)) return { ok: false, error: "Nouran assigns prospects. Ask her for these." };
      const r = await q("update prospects set owner_id = $2 where id = any($1::uuid[]) and owner_id is null returning id", [ids, me.user_id]);
      n = r.length;
    }
    if (change.stage) {
      if (!STAGE_KEYS.includes(change.stage)) return { ok: false, error: "Unknown stage" };
      if (change.stage === "invalid" && !INVALID_REASONS.some((x) => x.key === change.reason)) return { ok: false, error: "Pick why they're invalid: wrong details, or the company no longer exists." };
      for (const id of ids) { if (await canEditProspect(me, id)) { await setStageInner(id, change.stage, change.reason); n++; } }
    }
    if (change.tag) {
      const t = change.tag.trim().toLowerCase().slice(0, 30);
      const r = await q(`update prospects set tags = array(select distinct unnest(tags || array[$2::text])) where id = any($1::uuid[]) ${isLead(me.role) ? "" : "and owner_id = $3"} returning id`, isLead(me.role) ? [ids, t] : [ids, t, me.user_id]);
      n = r.length;
    }
    back();
    return { ok: true, data: n };
  } catch (e) { return fail(e); }
}
/**
 * Smart assign: shares prospects out between the chosen people, evening out how many open prospects each already has.
 * With "group", companies in the same city and industry go to the same person, so one person owns a whole segment.
 */
export async function smartAssign(ids: string[], people: string[], o: { group?: boolean; onlyUnassigned?: boolean } = {}): Promise<Result<Record<string, number>>> {
  try {
    const me = await getMe();
    if (!isLead(me.role)) return { ok: false, error: "Only Nouran (or Amir) assigns prospects." };
    if (!ids.length || !people.length) return { ok: false, error: "Pick prospects and at least one person." };
    const valid = (await q<{ user_id: string }>("select user_id from members where is_active and user_id = any($1)", [people])).map((x) => x.user_id);
    if (!valid.length) return { ok: false, error: "Pick at least one active person." };
    const rows = await q<{ id: string; city: string | null; industry: string | null; owner_id: string | null; fit_class: number | null }>(
      "select id, city, industry, owner_id, fit_class from prospects where id = any($1::uuid[]) and do_not_contact is null order by fit_class desc nulls last, company", [ids]);
    const todo = o.onlyUnassigned ? rows.filter((r) => !r.owner_id) : rows;
    const load = new Map<string, number>(valid.map((u) => [u, 0]));
    for (const r of await q<{ owner_id: string; n: number }>("select owner_id, count(*)::int n from prospects where owner_id = any($1) and stage <> all($2::text[]) group by owner_id", [valid, ["won", "lost", "no_reply", ...OUT_OF_FUNNEL]])) load.set(r.owner_id, r.n);
    const lightest = () => [...load.entries()].sort((a, b) => a[1] - b[1])[0][0];
    const plan = new Map<string, string[]>(valid.map((u) => [u, []]));
    const groups = new Map<string, typeof todo>();
    for (const r of todo) { const k = o.group ? `${r.city ?? ""}|${r.industry ?? ""}` : r.id; groups.set(k, [...(groups.get(k) ?? []), r]); }
    for (const g of [...groups.values()].sort((a, b) => b.length - a.length)) {
      const who = lightest();
      plan.get(who)!.push(...g.map((x) => x.id));
      load.set(who, load.get(who)! + g.length);
    }
    const out: Record<string, number> = {};
    for (const [who, list] of plan) {
      if (!list.length) continue;
      await q("update prospects set owner_id = $2 where id = any($1::uuid[])", [list, who]);
      out[who] = list.length;
      if (who !== me.user_id) await notify([who], "tasks", { title: `${list.length} prospect${list.length > 1 ? "s" : ""} for you`, body: `${me.full_name.split(" ")[0]} gave you ${list.length} compan${list.length > 1 ? "ies" : "y"}.`, url: "/prospects?scope=mine" });
    }
    await log(null, me.user_id, "assigned", 0, { counts: out });
    back();
    return { ok: true, data: out };
  } catch (e) { return fail(e); }
}

export async function setNextAction(id: string, at: string | null): Promise<Result> {
  try {
    const me = await getMe(); await mustEdit(me, id);
    await q("update prospects set next_action_at = $2 where id = $1", [id, at ? new Date(at) : null]);
    back(id); return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}
export async function setTags(id: string, tags: string[]): Promise<Result> {
  try {
    const me = await getMe(); await mustEdit(me, id);
    const clean = [...new Set(tags.map((t) => t.trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12);
    await q("update prospects set tags = $2 where id = $1", [id, clean]);
    back(id); return { ok: true, data: undefined };
  } catch (e) { return fail(e); }
}
export async function saveView(name: string, query: string, shared: boolean): Promise<Result<{ id: string; name: string; query: string; shared: boolean; mine: boolean }>> {
  try {
    const me = await getMe();
    const n = name.trim().slice(0, 40);
    if (!n) return { ok: false, error: "Give the view a name." };
    const r = await one<{ id: string }>("insert into saved_views (user_id, name, query, shared) values ($1,$2,$3,$4) returning id", [me.user_id, n, query.slice(0, 2000), shared && isLead(me.role)]);
    return { ok: true, data: { id: r!.id, name: n, query, shared: shared && isLead(me.role), mine: true } };
  } catch (e) { return fail(e); }
}
export async function deleteView(id: string) {
  const me = await getMe();
  await q("delete from saved_views where id = $1 and (user_id = $2 or $3)", [id, me.user_id, me.role === "owner"]);
}
