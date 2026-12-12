"use server";
import { syncLedger } from "@/lib/ledger";
import { revalidatePath } from "next/cache";
import { getMe, isLead, type Me } from "@/lib/me";
import { q, one, pool } from "@/lib/db";
import { sendMail, sendSystemMail } from "@/lib/mail";
import { notify } from "@/lib/push";
import {
  company, nextNumber, publicToken, contentHash, getClient, contactsOf, logDoc, clientContext, emailClientUsers, tellTeam, type ClientRow,
} from "@/lib/biz";
import { issueLinkToken, siteUrl } from "@/lib/portal";
import { ensureClientFor, afterAccepted } from "@/lib/biz";
import {
  totals, vatFor, currencyFor, milestoneSum, mergeTemplate, fmtMoney, fmtDate, KIND_LABEL, CURRENCIES, MILESTONE_AR,
  type Doc, type DocItem, type DocKind, type Milestone, type Phase, type DocStatus,
} from "@/lib/docs";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const fail = (e: unknown): { ok: false; error: string } => {
  const m = e instanceof Error ? e.message : String(e);
  if (/api[_ -]?key|authentication|401|x-api-key/i.test(m)) return { ok: false, error: "Claude isn't connected. Add the Claude API key on the Connections page." };
  if (/credit|billing|balance/i.test(m)) return { ok: false, error: "The Claude account has no credit left. Add credit in the Claude Console." };
  if (/EAUTH|Invalid login|535/i.test(m)) return { ok: false, error: "Zoho refused the mailbox login. Check the app password on the Connections page." };
  return { ok: false, error: m.length < 220 ? m : "Something went wrong. Try again in a minute." };
};
const str = (v: unknown, max = 5000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

// ---------- Access ----------
async function canClient(me: Me, clientId: string | null) {
  if (isLead(me.role) || !clientId) return true;
  const c = await one<{ account_manager_id: string | null }>("select account_manager_id from clients where id = $1", [clientId]);
  return !c?.account_manager_id || c.account_manager_id === me.user_id;
}
async function mustClient(me: Me, clientId: string | null) {
  if (!(await canClient(me, clientId))) throw new Error("This client is managed by someone else. Ask Nouran or Amir.");
}
/** Quotes, invoices and contracts are prepared only by Amir and Nouran. Templates are Amir's alone, since they hold his prices. */
async function loadDoc(me: Me, id: string) {
  if (!isLead(me.role)) throw new Error("Only Amir and Nouran prepare quotes, invoices and contracts.");
  const d = await one<Doc>("select * from docs where id = $1", [id]);
  if (!d) throw new Error("That document no longer exists.");
  if (d.is_template && me.role !== "owner") throw new Error("Only Amir edits templates, because they carry his prices.");
  return d;
}
const mustLeadRole = (me: Me) => { if (!isLead(me.role)) throw new Error("Only Amir and Nouran prepare quotes, invoices and contracts."); };
/** Amir and Nouran both sign off every version before it reaches a client. Only people who have finished joining HQ count. */
async function approvers() { return (await q<{ user_id: string; full_name: string }>("select user_id, full_name from members where is_active and role in ('owner','manager') and onboarded_at is not null order by role desc")); }
async function settleApproval(id: string) {
  const d = await one<Doc & { approvals: Record<string, string> }>("select * from docs where id = $1", [id]);
  if (!d) return false;
  const h = contentHash(d);
  const need = await approvers();
  const all = need.length > 0 && need.every((a) => d.approvals?.[a.user_id] === h);
  if (all) await q("update docs set approval_status = 'approved', approved_hash = $2, approved_at = now() where id = $1", [id, h]);
  return all;
}
const touch = (clientId?: string | null, docId?: string | null) => {
  revalidatePath("/docs"); revalidatePath("/clients");
  if (clientId) revalidatePath(`/clients/${clientId}`);
  if (docId) revalidatePath(`/docs/${docId}`);
};

// ---------- Clients ----------
export type ClientIn = Partial<Omit<ClientRow, "id">> & { id?: string; name: string };
export async function saveClient(c: ClientIn): Promise<Result<string>> {
  try {
    const me = await getMe();
    const name = str(c.name, 200);
    if (!name) throw new Error("Add the client's name.");
    const country = (str(c.country, 2) ?? "SA").toUpperCase();
    const vals = [name, str(c.legal_name, 200), str(c.website, 300), str(c.industry, 100), country, str(c.city, 100), str(c.address, 500), str(c.vat_number, 50), str(c.cr_number, 50),
      CURRENCIES.includes((c.currency ?? "") as never) ? c.currency : currencyFor(country), c.language === "ar" ? "ar" : "en",
      ["lead", "active", "paused", "past"].includes(c.status ?? "") ? c.status : "active", c.account_manager_id || null, str(c.notes, 4000)];
    if (c.id) {
      await mustClient(me, c.id);
      if (!isLead(me.role)) vals[12] = (await getClient(c.id))?.account_manager_id ?? null; // only leads reassign
      await q(`update clients set name=$2, legal_name=$3, website=$4, industry=$5, country=$6, city=$7, address=$8, vat_number=$9, cr_number=$10, currency=$11, language=$12, status=$13, account_manager_id=$14, notes=$15 where id=$1`, [c.id, ...vals]);
      touch(c.id);
      return ok(c.id);
    }
    if (!isLead(me.role)) vals[12] = me.user_id;
    const r = await one<{ id: string }>(`insert into clients (name, legal_name, website, industry, country, city, address, vat_number, cr_number, currency, language, status, account_manager_id, notes, created_by, prospect_id)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`, [...vals, me.user_id, c.prospect_id ?? null]);
    touch(r!.id);
    return ok(r!.id);
  } catch (e) { return fail(e); }
}

/** Makes a client from a prospect (or returns the one already made). Copies its emails and phones as contacts. */
export async function clientFromProspect(prospectId: string): Promise<Result<string>> {
  try {
    const me = await getMe();
    return ok(await ensureClientFor(prospectId, me.user_id));
  } catch (e) { return fail(e); }
}
export async function saveContact(c: { id?: string; client_id: string; name: string; title?: string; email?: string; phone?: string; is_primary?: boolean; signs_contracts?: boolean }): Promise<Result<string>> {
  try {
    const me = await getMe();
    await mustClient(me, c.client_id);
    const name = str(c.name, 150);
    if (!name) throw new Error("Add the contact's name.");
    const email = str(c.email, 200)?.toLowerCase() ?? null;
    if (email && !emailOk(email)) throw new Error("That email address doesn't look right.");
    if (c.is_primary) await q("update client_contacts set is_primary = false where client_id = $1", [c.client_id]);
    const vals = [name, str(c.title, 120), email, str(c.phone, 40), !!c.is_primary, !!c.signs_contracts];
    let id = c.id;
    if (id) await q("update client_contacts set name=$3, title=$4, email=$5, phone=$6, is_primary=$7, signs_contracts=$8 where id=$1 and client_id=$2", [id, c.client_id, ...vals]);
    else id = (await one<{ id: string }>("insert into client_contacts (client_id, name, title, email, phone, is_primary, signs_contracts) values ($1,$2,$3,$4,$5,$6,$7) returning id", [c.client_id, ...vals]))!.id;
    touch(c.client_id);
    return ok(id!);
  } catch (e) { return fail(e); }
}
export async function removeContact(id: string): Promise<Result> {
  try {
    const me = await getMe();
    const c = await one<{ client_id: string }>("select client_id from client_contacts where id = $1", [id]);
    if (!c) return ok(undefined);
    await mustClient(me, c.client_id);
    await q("update portal_users set is_active = false where contact_id = $1", [id]);
    await q("delete from client_contacts where id = $1", [id]);
    touch(c.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

/** Gives a contact access to the client portal and emails them a link to set their password. */
export async function invitePortal(contactId: string): Promise<Result<{ link: string; emailed: boolean }>> {
  try {
    const me = await getMe();
    const c = await one<{ client_id: string; name: string; email: string | null; client_name: string; language: string }>(
      "select cc.client_id, cc.name, cc.email, c.name client_name, c.language from client_contacts cc join clients c on c.id = cc.client_id where cc.id = $1", [contactId]);
    if (!c) throw new Error("That contact no longer exists.");
    await mustClient(me, c.client_id);
    if (!c.email) throw new Error("Add an email address for this contact first.");
    const other = await one<{ client_id: string }>("select client_id from portal_users where email = $1", [c.email]);
    if (other && other.client_id !== c.client_id) throw new Error("That email already has portal access for another client.");
    const u = await one<{ id: string }>(`insert into portal_users (client_id, contact_id, email, name, invited_by, invited_at, is_active) values ($1,$2,$3,$4,$5, now(), true)
      on conflict (email) do update set contact_id = excluded.contact_id, name = excluded.name, invited_by = excluded.invited_by, invited_at = now(), is_active = true returning id`,
      [c.client_id, contactId, c.email, c.name, me.user_id]);
    const token = await issueLinkToken(u!.id, "invite");
    const link = `${siteUrl()}/portal/set-password?token=${token}`;
    const ar = c.language === "ar";
    let emailed = true;
    try {
      await sendSystemMail({
        to: c.email, fromName: `${me.full_name} at Standouta`, replyTo: me.send_as ?? me.email, rtl: ar,
        subject: ar ? `دعوة إلى بوابة عملاء ستاندأوتا` : `Your Standouta client portal`,
        text: ar
          ? `مرحبًا ${c.name.split(" ")[0]},\n\nجهّزنا لكم بوابة خاصة لمتابعة مشاريع ${c.client_name}: مراحل العمل، التحديثات، عروض الأسعار والفواتير والعقود، وطلب تعديلات أو اجتماع في أي وقت.\n\nاضغط الرابط أدناه لتعيين كلمة المرور. الرابط صالح لمدة ٧ أيام.\n\n${me.full_name}\nStandouta`
          : `Hi ${c.name.split(" ")[0]},\n\nWe've set up a private portal for ${c.client_name}. You can follow your project's progress and updates, see quotes, invoices and contracts, and send edit requests or ask for a meeting whenever you need.\n\nUse the link below to set your password. It works for 7 days.\n\n${me.full_name}\nStandouta`,
        cta: { url: link, label: ar ? "تعيين كلمة المرور" : "Set your password" },
      });
    } catch { emailed = false; }
    touch(c.client_id);
    return ok({ link, emailed });
  } catch (e) { return fail(e); }
}
export async function setPortalAccess(portalUserId: string, active: boolean): Promise<Result> {
  try {
    const me = await getMe();
    const u = await one<{ client_id: string }>("select client_id from portal_users where id = $1", [portalUserId]);
    if (!u) throw new Error("That portal user no longer exists.");
    await mustClient(me, u.client_id);
    await q("update portal_users set is_active = $2 where id = $1", [portalUserId, active]);
    if (!active) await q("delete from portal_sessions where portal_user_id = $1", [portalUserId]);
    touch(u.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

// ---------- Projects, milestones and updates ----------
export async function saveProject(p: { id?: string; client_id: string; name: string; summary?: string; services?: string[]; account_manager_id?: string | null; starts_on?: string | null; due_on?: string | null; value?: number | null; currency?: string; status?: string; visible_to_client?: boolean }): Promise<Result<string>> {
  try {
    const me = await getMe();
    await mustClient(me, p.client_id);
    const name = str(p.name, 200);
    if (!name) throw new Error("Give the project a name.");
    const cl = await getClient(p.client_id);
    const vals = [name, str(p.summary, 2000), p.services ?? [], p.account_manager_id || cl?.account_manager_id || me.user_id, p.starts_on || null, p.due_on || null, p.value || null, p.currency ?? cl?.currency ?? "SAR",
      ["active", "paused", "delivered"].includes(p.status ?? "") ? p.status : "active", p.visible_to_client ?? true];
    let id = p.id;
    if (id) await q("update projects set name=$3, summary=$4, services=$5, account_manager_id=$6, starts_on=$7, due_on=$8, value=$9, currency=$10, status=$11, visible_to_client=$12 where id=$1 and client_id=$2", [id, p.client_id, ...vals]);
    else id = (await one<{ id: string }>("insert into projects (client_id, prospect_id, name, summary, services, account_manager_id, starts_on, due_on, value, currency, status, visible_to_client) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id",
      [p.client_id, cl?.prospect_id ?? null, ...vals]))!.id;
    touch(p.client_id);
    return ok(id!);
  } catch (e) { return fail(e); }
}
async function projectClient(me: Me, projectId: string) {
  const p = await one<{ client_id: string | null; name: string }>("select client_id, name from projects where id = $1", [projectId]);
  if (!p) throw new Error("That project no longer exists.");
  await mustClient(me, p.client_id);
  return p;
}
export async function addMilestones(projectId: string, titles: string[], due?: string | null): Promise<Result> {
  try {
    const me = await getMe();
    const p = await projectClient(me, projectId);
    const max = (await one<{ m: number }>("select coalesce(max(sort),0)::int m from project_milestones where project_id = $1", [projectId]))!.m;
    for (const [i, t] of titles.map((x) => x.trim()).filter(Boolean).slice(0, 30).entries())
      await q("insert into project_milestones (project_id, title, due_on, sort) values ($1,$2,$3,$4)", [projectId, t.slice(0, 200), due || null, max + i + 1]);
    touch(p.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function toggleMilestone(id: string, done: boolean): Promise<Result> {
  try {
    const me = await getMe();
    const m = await one<{ project_id: string; title: string }>("select project_id, title from project_milestones where id = $1", [id]);
    if (!m) throw new Error("That milestone no longer exists.");
    const p = await projectClient(me, m.project_id);
    await q("update project_milestones set done_at = case when $2 then now() else null end where id = $1", [id, done]);
    touch(p.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function editMilestone(id: string, patch: { title?: string; due_on?: string | null; visible_to_client?: boolean; remove?: boolean }): Promise<Result> {
  try {
    const me = await getMe();
    const m = await one<{ project_id: string }>("select project_id from project_milestones where id = $1", [id]);
    if (!m) return ok(undefined);
    const p = await projectClient(me, m.project_id);
    if (patch.remove) await q("delete from project_milestones where id = $1", [id]);
    else await q("update project_milestones set title = coalesce($2, title), due_on = case when $3::boolean then $4::date else due_on end, visible_to_client = coalesce($5, visible_to_client) where id = $1",
      [id, str(patch.title, 200), patch.due_on !== undefined, patch.due_on || null, patch.visible_to_client ?? null]);
    touch(p.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function postUpdate(projectId: string, body: string, link: string | null, visible: boolean, emailClient: boolean): Promise<Result<number>> {
  try {
    const me = await getMe();
    const p = await projectClient(me, projectId);
    const text = str(body, 4000);
    if (!text) throw new Error("Write the update first.");
    const url = str(link, 500);
    if (url && !/^https:\/\//i.test(url)) throw new Error("Links must start with https://");
    await q("insert into project_updates (project_id, author_id, body, link, visible_to_client) values ($1,$2,$3,$4,$5)", [projectId, me.user_id, text, url, visible]);
    let sent = 0;
    if (visible && emailClient && p.client_id)
      sent = await emailClientUsers(p.client_id, { subject: `Update on ${p.name}`, text: `${me.full_name.split(" ")[0]} posted an update on ${p.name}:\n\n${text}`, ctaPath: `/portal/projects/${projectId}`, ctaLabel: "Open the project" });
    touch(p.client_id);
    return ok(sent);
  } catch (e) { return fail(e); }
}

// ---------- Client requests and meetings (staff side) ----------
export async function setRequestStatus(id: string, status: string): Promise<Result> {
  try {
    const me = await getMe();
    const r = await one<{ client_id: string; title: string; task_id: string | null }>("select client_id, title, task_id from client_requests where id = $1", [id]);
    if (!r) throw new Error("That request no longer exists.");
    await mustClient(me, r.client_id);
    if (!["open", "in_progress", "waiting_client", "done", "declined"].includes(status)) throw new Error("Unknown status");
    await q("update client_requests set status = $2 where id = $1", [id, status]);
    if (r.task_id && (status === "done" || status === "declined")) await q("update tasks set status = 'done', done_at = now() where id = $1", [r.task_id]);
    if (status === "done") await emailClientUsers(r.client_id, { subject: `Done: ${r.title}`, text: `Your request "${r.title}" is done. Have a look and tell us if anything needs another pass.`, ctaPath: `/portal/requests/${id}`, ctaLabel: "See the request" });
    touch(r.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function replyToRequest(id: string, body: string, emailClient = true): Promise<Result> {
  try {
    const me = await getMe();
    const r = await one<{ client_id: string; title: string; status: string }>("select client_id, title, status from client_requests where id = $1", [id]);
    if (!r) throw new Error("That request no longer exists.");
    await mustClient(me, r.client_id);
    const text = str(body, 4000);
    if (!text) throw new Error("Write a reply first.");
    await q("insert into request_comments (request_id, member_id, body) values ($1,$2,$3)", [id, me.user_id, text]);
    if (r.status === "open") await q("update client_requests set status = 'in_progress' where id = $1", [id]);
    else await q("update client_requests set updated_at = now() where id = $1", [id]);
    if (emailClient) await emailClientUsers(r.client_id, { subject: `Re: ${r.title}`, text: `${me.full_name.split(" ")[0]} replied to "${r.title}":\n\n${text}`, ctaPath: `/portal/requests/${id}`, ctaLabel: "Reply in the portal" });
    touch(r.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function requestToTask(id: string, assignee: string | null): Promise<Result> {
  try {
    const me = await getMe();
    const r = await one<{ client_id: string; title: string; body: string; project_id: string | null; task_id: string | null; priority: string }>("select * from client_requests where id = $1", [id]);
    if (!r) throw new Error("That request no longer exists.");
    await mustClient(me, r.client_id);
    if (r.task_id) return ok(undefined);
    const who = (isLead(me.role) ? assignee : null) || me.user_id;
    const t = await one<{ id: string }>("insert into tasks (title, notes, assignee_id, created_by, project_id, priority) values ($1,$2,$3,$4,$5,$6) returning id",
      [`Client request: ${r.title}`, r.body, who, me.user_id, r.project_id, r.priority === "urgent" ? 1 : 3]);
    await q("update client_requests set task_id = $2, status = case when status = 'open' then 'in_progress' else status end where id = $1", [id, t!.id]);
    if (who !== me.user_id) await notify([who], "tasks", { title: "New task from a client request", body: r.title, url: "/tasks" });
    touch(r.client_id); revalidatePath("/tasks");
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function confirmMeeting(id: string, startsAt: string, opts: { location?: string | null; link?: string | null; note?: string | null }): Promise<Result> {
  try {
    const me = await getMe();
    const m = await one<{ client_id: string; topic: string; minutes: number; mode: string; project_id: string | null; client_name: string; prospect_id: string | null }>(
      "select mr.*, c.name client_name, c.prospect_id from meeting_requests mr join clients c on c.id = mr.client_id where mr.id = $1", [id]);
    if (!m) throw new Error("That meeting request no longer exists.");
    await mustClient(me, m.client_id);
    const at = new Date(startsAt);
    if (isNaN(+at)) throw new Error("Pick a time.");
    const link = str(opts.link, 500);
    if (link && !/^https:\/\//i.test(link)) throw new Error("Meeting links must start with https://");
    const ev = await one<{ id: string }>("insert into events (title, kind, starts_at, ends_at, location, prospect_id, project_id, owner_id, client_id, meeting_link) values ($1,'meeting',$2,$3,$4,$5,$6,$7,$8,$9) returning id",
      [`${m.client_name}: ${m.topic}`, at, new Date(+at + m.minutes * 6e4), str(opts.location, 300), m.prospect_id, m.project_id, me.user_id, m.client_id, link]);
    await q("update meeting_requests set status = 'confirmed', confirmed_at = $2, event_id = $3, staff_note = $4 where id = $1", [id, at, ev!.id, str(opts.note, 1000)]);
    const when = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Riyadh", timeZoneName: "short" }).format(at);
    await emailClientUsers(m.client_id, {
      subject: `Meeting confirmed: ${m.topic}`,
      text: `We're confirmed for ${when} (${m.minutes} minutes) about "${m.topic}".${link ? `\n\nJoin here: ${link}` : opts.location ? `\n\nWhere: ${opts.location}` : ""}${opts.note ? `\n\n${opts.note}` : ""}\n\n${me.full_name}`,
      ctaPath: "/portal/meetings", ctaLabel: "See your meetings",
    });
    touch(m.client_id); revalidatePath("/calendar");
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function declineMeeting(id: string, note: string): Promise<Result> {
  try {
    const me = await getMe();
    const m = await one<{ client_id: string; topic: string }>("select client_id, topic from meeting_requests where id = $1", [id]);
    if (!m) throw new Error("That meeting request no longer exists.");
    await mustClient(me, m.client_id);
    await q("update meeting_requests set status = 'declined', staff_note = $2 where id = $1", [id, str(note, 1000)]);
    await emailClientUsers(m.client_id, { subject: `About your meeting request: ${m.topic}`, text: `None of the suggested times work for us.${note ? `\n\n${note}` : ""}\n\nCould you suggest a few other times?`, ctaPath: "/portal/meetings", ctaLabel: "Suggest new times" });
    touch(m.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

// ---------- Documents ----------
async function defaultsFor(kind: DocKind, clientId: string | null) {
  const co = await company();
  const cl = clientId ? await getClient(clientId) : null;
  const lang = cl?.language ?? "en";
  const days = kind === "invoice" ? co.invoice_due_days ?? 7 : co.quote_valid_days ?? 14;
  return {
    co, cl, lang,
    currency: cl?.currency ?? "SAR",
    vat: vatFor(cl?.country ?? "SA"),
    due: kind === "contract" ? null : new Date(Date.now() + days * 864e5).toISOString().slice(0, 10),
    terms: kind === "contract" ? null : (lang === "ar" ? co.default_terms_ar : co.default_terms) ?? null,
  };
}

export async function createDoc(o: { kind: DocKind; client_id?: string | null; prospect_id?: string | null; project_id?: string | null; title?: string; template_id?: string | null; contract_template_id?: string | null }): Promise<Result<string>> {
  try {
    const me = await getMe();
    mustLeadRole(me);
    if (!["quote", "invoice", "contract"].includes(o.kind)) throw new Error("Unknown document type");
    let clientId = o.client_id ?? null;
    if (!clientId && o.prospect_id) clientId = await ensureClientFor(o.prospect_id, me.user_id);
    const d = await defaultsFor(o.kind, clientId);
    const tpl = o.template_id ? await one<Doc>("select * from docs where id = $1 and is_template", [o.template_id]) : null;
    const lang = tpl?.language ?? d.lang;
    let body: string | null = null;
    if (o.kind === "contract") {
      const t = o.contract_template_id
        ? await one<{ body: string }>("select body from contract_templates where id = $1", [o.contract_template_id])
        : await one<{ body: string }>("select body from contract_templates where language = $1 order by is_default desc, created_at limit 1", [lang]);
      body = t ? fillContract(t.body, d.cl, null, lang) : "";
    }
    const title = str(o.title, 200) ?? tpl?.title ?? (o.kind === "quote" ? (lang === "ar" ? "عرض سعر" : "Proposal") : o.kind === "invoice" ? (lang === "ar" ? "فاتورة" : "Invoice") : (lang === "ar" ? "اتفاقية تقديم خدمات" : "Services agreement"));
    const r = await one<{ id: string }>(`insert into docs (kind, number, client_id, prospect_id, project_id, title, language, currency, vat_pct, due_date, terms, body, items, milestones, timeline, intro, service, public_token, created_by)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) returning id`,
      [o.kind, await nextNumber(o.kind), clientId, o.prospect_id ?? d.cl?.prospect_id ?? null, o.project_id ?? null, title, lang, tpl?.currency ?? d.currency, d.vat, d.due,
       tpl?.terms ?? (lang === d.lang ? d.terms : (lang === "ar" ? d.co.default_terms_ar : d.co.default_terms) ?? null), body,
       JSON.stringify(tpl ? tpl.items : o.kind === "contract" ? [] : [{ name: "", qty: 1, price: 0 }]),
       JSON.stringify(tpl ? tpl.milestones : o.kind === "quote" ? [{ label: lang === "ar" ? "عند التوقيع" : "On signing", pct: 50 }, { label: lang === "ar" ? "عند التسليم" : "On delivery", pct: 50 }] : []),
       JSON.stringify(tpl?.timeline ?? []), tpl?.intro ?? null, tpl?.service ?? null, publicToken(), me.user_id]);
    await logDoc(r!.id, "created", me.user_id, tpl ? `From the template “${tpl.template_name ?? tpl.title}”` : null);
    touch(clientId, r!.id);
    return ok(r!.id);
  } catch (e) { return fail(e); }
}

function fillContract(body: string, cl: ClientRow | null, quote: Doc | null, lang: "en" | "ar") {
  const t = quote ? totals(quote) : null;
  const ar = lang === "ar";
  const scope = quote ? quote.items.filter((i) => !i.optional || i.selected).map((i) => `- ${i.name}${i.description ? `: ${i.description}` : ""}`).join("\n") : "{{scope}}";
  const ms = quote?.milestones?.length ? quote.milestones.map((m) => `${m.pct}% ${ar ? MILESTONE_AR[m.label] ?? m.label : m.label}`).join(ar ? "، " : ", ") : null;
  const dur = quote?.timeline?.length ? quote.timeline.map((p) => p.duration).filter(Boolean).join(" + ") : null;
  return mergeTemplate(body, {
    date: fmtDate(new Date(), lang),
    client_name: cl?.legal_name || cl?.name || "{{client_name}}",
    client_address: [cl?.address, cl?.city, cl?.cr_number ? `${ar ? "سجل تجاري" : "CR"} ${cl.cr_number}` : null].filter(Boolean).join(", ") || "{{client_address}}",
    scope,
    total: t ? `${fmtMoney(t.total, quote!.currency, lang)}${quote!.vat_pct ? (ar ? ` شاملة ضريبة القيمة المضافة ${quote!.vat_pct}%` : ` including ${quote!.vat_pct}% VAT`) : ""}` : "{{total}}",
    payment_terms: ms ?? "{{payment_terms}}",
    duration: dur ?? "{{duration}}",
  });
}

export type DocPatch = Partial<Pick<Doc, "title" | "language" | "currency" | "intro" | "items" | "discount" | "vat_pct" | "milestones" | "timeline" | "terms" | "body" | "issue_date" | "due_date" | "client_id" | "project_id">>;
export async function saveDoc(id: string, patch: DocPatch): Promise<Result<{ updated_at: string }>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (["accepted", "signed", "paid", "partial", "void"].includes(d.status) && me.role !== "owner")
      throw new Error("This document was already accepted or paid. Only Amir can change it now.");
    const items: DocItem[] = (patch.items ?? d.items).slice(0, 100).map((i) => ({
      name: String(i.name ?? "").slice(0, 300), description: i.description ? String(i.description).slice(0, 2000) : undefined,
      qty: Math.max(0, Number(i.qty) || 0), unit: i.unit ? String(i.unit).slice(0, 30) : undefined, price: Math.max(0, Number(i.price) || 0),
      discount_pct: Math.min(100, Math.max(0, Number(i.discount_pct) || 0)) || undefined, optional: !!i.optional || undefined, selected: i.optional ? !!i.selected : undefined,
    }));
    const milestones: Milestone[] = (patch.milestones ?? d.milestones).slice(0, 12).map((m) => ({ label: String(m.label ?? "").slice(0, 120), pct: Math.max(0, Number(m.pct) || 0), due: m.due ? String(m.due).slice(0, 60) : undefined }));
    const timeline: Phase[] = (patch.timeline ?? d.timeline).slice(0, 20).map((p) => ({ phase: String(p.phase ?? "").slice(0, 120), duration: p.duration ? String(p.duration).slice(0, 60) : undefined, details: p.details ? String(p.details).slice(0, 600) : undefined }));
    const cur = patch.currency && CURRENCIES.includes(patch.currency as never) ? patch.currency : d.currency;
    const r = await one<{ updated_at: string }>(`update docs set title=$2, language=$3, currency=$4, intro=$5, items=$6, discount=$7, vat_pct=$8, milestones=$9, timeline=$10, terms=$11, body=$12,
        issue_date=$13, due_date=$14, client_id=$15, project_id=$16 where id=$1 returning updated_at`, [id,
      str(patch.title ?? d.title, 200) ?? d.title, (patch.language ?? d.language) === "ar" ? "ar" : "en", cur, patch.intro !== undefined ? str(patch.intro, 3000) : d.intro,
      JSON.stringify(items), Math.max(0, Number(patch.discount ?? d.discount) || 0), Math.min(100, Math.max(0, Number(patch.vat_pct ?? d.vat_pct) || 0)),
      JSON.stringify(milestones), JSON.stringify(timeline), patch.terms !== undefined ? str(patch.terms, 6000) : d.terms, patch.body !== undefined ? str(patch.body, 60000) : d.body,
      patch.issue_date || d.issue_date, patch.due_date === undefined ? d.due_date : patch.due_date || null, patch.client_id === undefined ? d.client_id : patch.client_id, patch.project_id === undefined ? d.project_id : patch.project_id]);
    // Any change to what the client sees cancels an earlier approval.
    const given = (d as Doc & { approvals?: Record<string, string> }).approvals ?? {};
    if (d.approval_status === "approved" || d.approval_status === "pending" || Object.keys(given).length) {
      const now = await one<Doc>("select * from docs where id = $1", [id]);
      const h = now ? contentHash(now) : null;
      if (h && Object.values(given).some((x) => x !== h) || (h && d.approval_status === "approved" && h !== d.approved_hash)) {
        await q("update docs set approval_status = 'none', approvals = '{}', approval_note = 'Changed after approval' where id = $1", [id]);
        await logDoc(id, "approval_reset", me.user_id, "Edited after approval, so it needs approving again");
      }
    }
    revalidatePath("/docs");
    return ok({ updated_at: r!.updated_at });
  } catch (e) { return fail(e); }
}

export async function aiDraftDoc(id: string, ask: string): Promise<Result<{ title: string; intro: string; items: DocItem[]; timeline: Phase[]; milestones: Milestone[]; terms: string; questions: string[] }>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (d.kind === "contract") throw new Error("Use a quote for this. Contracts are filled from the accepted quote.");
    const brief = str(ask, 4000);
    if (!brief) throw new Error("Tell Claude what the client needs, the budget if you know it, and the timing.");
    const co = await company();
    const cl = d.client_id ? await getClient(d.client_id) : null;
    const catalog = await q<{ name: string; name_ar: string | null; unit: string; price: number | null; currency: string; description: string | null }>("select name, name_ar, unit, price, currency, description from catalog_items where active order by sort");
    const { draftDoc } = await import("@/lib/ai");
    const out = await draftDoc({
      kind: d.kind, language: d.language, currency: d.currency, client: cl?.name ?? "the client",
      clientContext: await clientContext(d.client_id, d.prospect_id), ask: brief, catalog: catalog.map((c) => ({ ...c, price: c.price == null ? null : Number(c.price) })),
      defaultTerms: d.language === "ar" ? co.default_terms_ar : co.default_terms,
    });
    await logDoc(id, "ai_draft", me.user_id, brief.slice(0, 300));
    const sum = milestoneSum(out.milestones);
    const milestones = sum > 0 && Math.abs(sum - 100) > 0.01 ? out.milestones.map((m) => ({ ...m, pct: Math.round((m.pct / sum) * 100) })) : out.milestones;
    return ok({
      title: out.title, intro: out.intro, terms: out.terms, questions: out.questions, timeline: out.timeline, milestones,
      items: out.items.map((i) => ({ name: i.name, description: i.description, qty: i.qty || 1, unit: i.unit, price: i.price || 0, optional: i.optional || undefined, selected: i.optional ? false : undefined })),
    });
  } catch (e) { return fail(e); }
}

/** Quote -> contract, or quote/contract -> invoices (one per payment milestone, or a single one). */
export async function convertDoc(id: string, to: "contract" | "invoice", mode: "milestones" | "full" = "milestones"): Promise<Result<string[]>> {
  try {
    const me = await getMe();
    const src = await loadDoc(me, id);
    const quote = src.kind === "quote" ? src : src.parent_id ? await one<Doc>("select * from docs where id = $1", [src.parent_id]) : null;
    if (!quote) throw new Error("Make this from a quote, so the scope and prices carry over.");
    const cl = quote.client_id ? await getClient(quote.client_id) : null;
    const d = await defaultsFor(to, quote.client_id);
    const made: string[] = [];
    if (to === "contract") {
      const ex = await one<{ id: string }>("select id from docs where parent_id = $1 and kind = 'contract' and status <> 'void'", [quote.id]);
      if (ex) return ok([ex.id]);
      const t = await one<{ body: string }>("select body from contract_templates where language = $1 order by is_default desc, created_at limit 1", [quote.language]);
      const r = await one<{ id: string }>(`insert into docs (kind, number, client_id, prospect_id, project_id, parent_id, title, language, currency, items, discount, vat_pct, milestones, timeline, body, public_token, created_by)
        values ('contract',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) returning id`,
        [await nextNumber("contract"), quote.client_id, quote.prospect_id, quote.project_id, quote.id, quote.language === "ar" ? `اتفاقية: ${quote.title}` : `Agreement: ${quote.title}`, quote.language, quote.currency,
         JSON.stringify(quote.items.filter((i) => !i.optional || i.selected)), quote.discount, quote.vat_pct, JSON.stringify(quote.milestones), JSON.stringify(quote.timeline),
         t ? fillContract(t.body, cl, quote, quote.language) : "", publicToken(), me.user_id]);
      made.push(r!.id);
    } else {
      const t = totals(quote);
      const ms = mode === "milestones" && quote.milestones.length ? quote.milestones : [{ label: quote.language === "ar" ? "كامل المبلغ" : "Full amount", pct: 100 }];
      const already = await one<{ n: number }>("select count(*)::int n from docs where parent_id = $1 and kind = 'invoice' and status <> 'void'", [quote.id]);
      if (already!.n) throw new Error("Invoices already exist for this quote. Open them from the quote's related documents.");
      for (const [i, m] of ms.entries()) {
        const label = quote.language === "ar" ? MILESTONE_AR[m.label] ?? m.label : m.label;
        const r = await one<{ id: string }>(`insert into docs (kind, number, client_id, prospect_id, project_id, parent_id, title, language, currency, items, discount, vat_pct, due_date, terms, public_token, created_by)
          values ('invoice',$1,$2,$3,$4,$5,$6,$7,$8,$9,0,$10,$11,$12,$13,$14) returning id`,
          [await nextNumber("invoice"), quote.client_id, quote.prospect_id, quote.project_id, quote.id, `${quote.title}: ${label}`, quote.language, quote.currency,
           JSON.stringify([{ name: `${label} (${m.pct}%)`, description: `${quote.language === "ar" ? "وفق عرض السعر" : "As per quotation"} ${quote.number}`, qty: 1, price: Math.round(t.taxable * m.pct) / 100 }]),
           quote.vat_pct, i === 0 ? d.due : null, d.terms, publicToken(), me.user_id]);
        made.push(r!.id);
      }
    }
    for (const x of made) await logDoc(x, "created", me.user_id, `From ${src.number}`);
    if (to === "invoice" && quote.status === "accepted") {
      // Prices come straight from the accepted quote, so these invoices start approved. Any edit needs Amir again.
      for (const x of made) {
        const inv = await one<Doc>("select * from docs where id = $1", [x]);
        const h = contentHash(inv!);
        await q("update docs set approval_status = 'approved', approved_hash = $2, approved_at = now(), approval_note = $3, approvals = $4 where id = $1", [x, h, `Prices from accepted quote ${quote.number}`, JSON.stringify(Object.fromEntries((await approvers()).map((a) => [a.user_id, h])))]);
      }
    }
    await logDoc(src.id, "converted", me.user_id, `Made ${made.length} ${to === "contract" ? "contract" : made.length > 1 ? "invoices" : "invoice"}`);
    touch(quote.client_id, id);
    return ok(made);
  } catch (e) { return fail(e); }
}

export async function duplicateDoc(id: string): Promise<Result<string>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    const r = await one<{ id: string }>(`insert into docs (kind, number, client_id, prospect_id, project_id, title, language, currency, intro, items, discount, vat_pct, milestones, timeline, terms, body, due_date, public_token, created_by)
      select kind, $2, client_id, prospect_id, project_id, title, language, currency, intro, items, discount, vat_pct, milestones, timeline, terms, body, $3, $4, $5 from docs where id = $1 returning id`,
      [id, await nextNumber(d.kind), (await defaultsFor(d.kind, d.client_id)).due, publicToken(), me.user_id]);
    await logDoc(r!.id, "created", me.user_id, `Copy of ${d.number}`);
    touch(d.client_id);
    return ok(r!.id);
  } catch (e) { return fail(e); }
}

export async function deleteDraft(id: string): Promise<Result> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (d.status !== "draft" || d.sent_at) throw new Error("Only drafts that were never sent can be deleted. Void it instead.");
    await q("delete from docs where id = $1", [id]);
    touch(d.client_id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

export async function setDocStatus(id: string, status: DocStatus, note?: string): Promise<Result> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    const allowed: Record<string, DocStatus[]> = { quote: ["draft", "sent", "accepted", "declined", "void"], contract: ["draft", "sent", "signed", "void"], invoice: ["draft", "sent", "void"] };
    if (!allowed[d.kind].includes(status)) throw new Error("That status doesn't apply here.");
    if (status === "void" && !isLead(me.role) && d.sent_at) throw new Error("Ask Amir or Nouran to void a sent document.");
    await q(`update docs set status = $2, accepted_at = case when $2 in ('accepted','signed') then coalesce(accepted_at, now()) else accepted_at end,
      accepted_name = case when $2 in ('accepted','signed') then coalesce(accepted_name, $3) else accepted_name end where id = $1`, [id, status, note ? `${note} (marked by ${me.full_name})` : `Marked by ${me.full_name}`]);
    await logDoc(id, status === "void" ? "void" : `marked_${status}`, me.user_id, note);
    if (status === "accepted" || status === "signed") await afterAccepted(d, me.user_id);
    touch(d.client_id, id);
    await syncLedger().catch(() => null);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

export async function prepareSend(id: string): Promise<Result<{ to: { name: string; email: string; primary: boolean }[]; subject: string; body: string; link: string; from: string }>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (!d.client_id) throw new Error("Choose the client first.");
    const cl = await getClient(d.client_id);
    const contacts = (await contactsOf(d.client_id)).filter((c) => c.email);
    const ar = d.language === "ar";
    const t = totals(d);
    const lead = contacts.find((c) => c.is_primary) ?? contacts[0];
    const generic = !lead || /^(info|sales|hello|contact|admin|support|office|team|marketing|mail|enquiries|inquiries)$/i.test(lead.name.trim()) || lead.name.includes("@");
    const first = generic ? (ar ? "فريق " + (cl?.name ?? "") : "team") : lead.name.split(" ")[0];
    const kindWord = ar ? KIND_LABEL[d.kind].ar : KIND_LABEL[d.kind].en.toLowerCase();
    const due = d.due_date ? fmtDate(d.due_date, d.language) : null;
    const body = ar
      ? `مرحبًا ${first}،\n\nمرفق ${kindWord} ${d.number}: ${d.title}${d.kind !== "contract" ? ` بإجمالي ${fmtMoney(t.total, d.currency, "ar")}` : ""}.${due ? `\n${d.kind === "invoice" ? "تاريخ الاستحقاق" : "صالح حتى"}: ${due}` : ""}\n\nيمكنكم ${d.kind === "quote" ? "مراجعته وقبوله" : d.kind === "contract" ? "مراجعتها وتوقيعها" : "الاطلاع عليها"} من الرابط أدناه. يسعدنا الرد على أي سؤال.\n\n${me.full_name}\n${me.title ?? ""}\nStandouta`
      : `Hi ${first},\n\nHere's ${d.kind === "invoice" ? "invoice" : d.kind === "contract" ? "the agreement" : "our quotation"} ${d.number}: ${d.title}${d.kind !== "contract" ? `, ${fmtMoney(t.total, d.currency)} in total` : ""}.${due ? `\n${d.kind === "invoice" ? "Due" : "Valid until"}: ${due}` : ""}\n\nYou can ${d.kind === "quote" ? "review and accept it" : d.kind === "contract" ? "review and sign it" : "view and download it"} from the link below. Happy to walk you through it on a quick call.\n\n${me.full_name}\n${me.title ?? ""}\nStandouta`;
    return ok({
      to: contacts.map((c) => ({ name: c.name, email: c.email!, primary: c.is_primary })),
      subject: ar ? `${KIND_LABEL[d.kind].ar} ${d.number} من ستاندأوتا` : `${KIND_LABEL[d.kind].en} ${d.number} from Standouta: ${d.title}`.slice(0, 140),
      body: body.replace(/\n{3,}/g, "\n\n"), link: `${siteUrl()}/d/${d.public_token}`, from: me.send_as ?? me.email,
    });
  } catch (e) { return fail(e); }
}
export async function aiCoverEmail(id: string, extra?: string): Promise<Result<{ subject: string; body: string }>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    const cl = d.client_id ? await getClient(d.client_id) : null;
    const contact = d.client_id ? (await contactsOf(d.client_id)).find((c) => c.email) : null;
    const { draftCoverEmail } = await import("@/lib/ai");
    return ok(await draftCoverEmail({ kind: KIND_LABEL[d.kind].en.toLowerCase(), language: d.language, client: cl?.name ?? "", contactName: contact?.name, title: `${d.number}: ${d.title}`,
      total: fmtMoney(totals(d).total, d.currency, d.language), due: d.due_date ? fmtDate(d.due_date, d.language) : null, senderName: me.full_name, senderTitle: me.title, extra: str(extra, 500) }));
  } catch (e) { return fail(e); }
}

export async function sendDoc(id: string, o: { to: string[]; cc?: string | null; subject: string; body: string }): Promise<Result<number>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (d.status === "void") throw new Error("This document is void.");
    if (d.is_template) throw new Error("This is a template. Create a document from it to send.");
    if (!d.client_id) throw new Error("Choose the client first.");
    if (!(d.approval_status === "approved" && d.approved_hash === contentHash(d)))
      throw new Error("Amir and Nouran both need to approve this version before it goes to the client. Use “Ask for approval”.");
    const t = totals(d);
    if (d.kind !== "contract" && t.total <= 0) throw new Error("The total is zero. Add prices before sending.");
    if (d.kind === "quote" && d.milestones.length && Math.abs(milestoneSum(d.milestones) - 100) > 0.01) throw new Error("The payment schedule should add up to 100%.");
    if (d.kind === "contract" && /\{\{[a-z_]+\}\}/.test(d.body ?? "")) throw new Error("The contract still has blanks like {{client_rep}}. Fill them in before sending.");
    const allowed = new Set((await contactsOf(d.client_id)).map((c) => c.email?.toLowerCase()).filter(Boolean));
    const to = [...new Set(o.to.map((x) => x.trim().toLowerCase()).filter(Boolean))];
    if (!to.length) throw new Error("Pick who to send it to.");
    for (const e of to) if (!emailOk(e)) throw new Error(`That address doesn't look right: ${e}`);
    const stranger = to.find((e) => !allowed.has(e));
    if (stranger) throw new Error(`${stranger} isn't a contact of this client yet. Add them as a contact first, so it's clear who gets client documents.`);
    const cc = str(o.cc, 300);
    if (cc && !cc.split(/[,;\s]+/).filter(Boolean).every(emailOk)) throw new Error("A Cc address doesn't look right.");
    const subject = str(o.subject, 200), body = str(o.body, 8000);
    if (!subject || !body) throw new Error("Add a subject and a message.");
    const ar = d.language === "ar";
    await sendMail({
      from: me.send_as ?? me.email, fromName: `${me.full_name} | Standouta`, to: to.join(", "), cc, subject, text: body, rtl: ar,
      cta: { url: `${siteUrl()}/d/${d.public_token}`, label: ar ? (d.kind === "quote" ? "عرض السعر" : d.kind === "contract" ? "مراجعة وتوقيع الاتفاقية" : "عرض الفاتورة") : d.kind === "quote" ? "View the quote" : d.kind === "contract" ? "Review and sign" : "View the invoice" },
    });
    await q("update docs set status = case when status = 'draft' then 'sent' else status end, sent_at = now() where id = $1", [id]);
    await logDoc(id, "sent", me.user_id, `To ${to.join(", ")}${cc ? `, cc ${cc}` : ""}`);
    if (d.kind === "quote" && d.prospect_id) {
      const moved = await one<{ id: string }>("update prospects set stage = 'proposal' where id = $1 and stage not in ('proposal','won') returning id", [d.prospect_id]);
      if (moved) {
        const pts = (await one<{ v: number }>("select (value->>'proposal')::int v from settings where key = 'points'"))?.v ?? 0;
        await q("insert into activities (prospect_id, actor_id, kind, points, meta) values ($1,$2,'proposal',$3,$4)", [d.prospect_id, me.user_id, pts, { doc: d.number }]);
      }
    }
    touch(d.client_id, id);
    await syncLedger().catch(() => null);
    return ok(to.length);
  } catch (e) { return fail(e); }
}

export async function recordPayment(id: string, p: { amount: number; paid_on?: string; method?: string; note?: string; account_id?: string | null }): Promise<Result> {
  try {
    const me = await getMe();
    if (!isLead(me.role)) throw new Error("Only Amir or Nouran record payments.");
    const d = await loadDoc(me, id);
    if (d.kind !== "invoice") throw new Error("Payments go on invoices.");
    const amount = Math.round(Number(p.amount) * 100) / 100;
    if (!(amount > 0)) throw new Error("Enter the amount received.");
    const c = await pool.connect();
    try {
      await c.query("begin");
      const me2 = await c.query<{ id: string }>("insert into hq.money_entries (kind, amount, currency, occurred_on, project_id, note, created_by) values ('revenue',$1,$2,coalesce($3::date, current_date),$4,$5,$6) returning id",
        [amount, d.currency, p.paid_on || null, d.project_id, `${d.number} ${d.title}`.slice(0, 200), me.user_id]);
      const acct = p.account_id && /^[0-9a-f-]{36}$/.test(p.account_id) ? (await c.query<{ id: string }>("select id from hq.fin_accounts where id = $1 and is_money and (currency is null or currency = $2)", [p.account_id, d.currency])).rows[0]?.id ?? null : null;
      await c.query("insert into hq.payments (doc_id, amount, paid_on, method, note, money_entry_id, created_by, account_id) values ($1,$2,coalesce($3::date, current_date),$4,$5,$6,$7,$8)",
        [id, amount, p.paid_on || null, str(p.method, 60), str(p.note, 500), me2.rows[0].id, me.user_id, acct]);
      const tot = totals(d).total;
      const paid = (await c.query<{ s: string }>("select coalesce(sum(amount),0) s from hq.payments where doc_id = $1", [id])).rows[0].s;
      await c.query("update hq.docs set paid_amount = $2, status = case when $2 >= $3 - 0.01 then 'paid' else 'partial' end where id = $1", [id, paid, tot]);
      await c.query("commit");
    } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
    await logDoc(id, "payment", me.user_id, `${fmtMoney(amount, d.currency)}${p.method ? ` by ${p.method}` : ""}`);
    await syncLedger().catch(() => null);
    revalidatePath("/money");
    touch(d.client_id, id);
    return ok(undefined);
  } catch (e) { return fail(e); }
}

// ---------- Settings: company, catalog, templates ----------
export async function saveCompany(v: Record<string, string>): Promise<Result> {
  try {
    const me = await getMe();
    if (me.role !== "owner") throw new Error("Only Amir can change company details.");
    const keys = ["brand", "legal_name", "legal_name_ar", "tagline", "country", "website", "email", "phone", "address", "tax_number", "cr_number", "payment_details", "default_terms", "default_terms_ar"];
    const cur = await company();
    const next: Record<string, unknown> = { ...cur };
    for (const k of keys) if (k in v) next[k] = String(v[k] ?? "").slice(0, 3000);
    for (const k of ["quote_valid_days", "invoice_due_days"]) if (k in v) next[k] = Math.min(120, Math.max(1, Number(v[k]) || 7));
    await q("insert into settings (key, value) values ('company', $1) on conflict (key) do update set value = excluded.value", [next]);
    revalidatePath("/docs/settings");
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function saveCatalogItem(i: { id?: string; name: string; name_ar?: string; description?: string; description_ar?: string; unit?: string; price?: number | null; currency?: string; active?: boolean }): Promise<Result<string>> {
  try {
    const me = await getMe();
    if (me.role !== "owner") throw new Error("Only Amir sets prices.");
    const name = str(i.name, 200);
    if (!name) throw new Error("Add a name.");
    const price = i.price === null || i.price === undefined || (i.price as unknown) === "" ? null : Math.max(0, Number(i.price) || 0);
    const vals = [name, str(i.name_ar, 200), str(i.description, 1000), str(i.description_ar, 1000), str(i.unit, 30) ?? "project", price, CURRENCIES.includes(i.currency as never) ? i.currency : "SAR", i.active ?? true];
    let id = i.id;
    if (id) await q("update catalog_items set name=$2, name_ar=$3, description=$4, description_ar=$5, unit=$6, price=$7, currency=$8, active=$9 where id=$1", [id, ...vals]);
    else id = (await one<{ id: string }>("insert into catalog_items (name, name_ar, description, description_ar, unit, price, currency, active, sort) values ($1,$2,$3,$4,$5,$6,$7,$8,(select coalesce(max(sort),0)+1 from catalog_items)) returning id", vals))!.id;
    revalidatePath("/docs/settings");
    return ok(id!);
  } catch (e) { return fail(e); }
}
export async function saveContractTemplate(t: { id?: string; name: string; language: "en" | "ar"; body: string; is_default?: boolean }): Promise<Result<string>> {
  try {
    const me = await getMe();
    if (!isLead(me.role)) throw new Error("Only Amir or Nouran edit contract templates.");
    const name = str(t.name, 200), body = str(t.body, 60000);
    if (!name || !body) throw new Error("Add a name and the contract text.");
    if (t.is_default) await q("update contract_templates set is_default = false where language = $1", [t.language]);
    let id = t.id;
    if (id) await q("update contract_templates set name=$2, language=$3, body=$4, is_default=$5 where id=$1", [id, name, t.language, body, !!t.is_default]);
    else id = (await one<{ id: string }>("insert into contract_templates (name, language, body, is_default) values ($1,$2,$3,$4) returning id", [name, t.language, body, !!t.is_default]))!.id;
    revalidatePath("/docs/settings");
    return ok(id!);
  } catch (e) { return fail(e); }
}

// ---------- Approval: Amir signs off every version before it reaches a client ----------
type ApprovalState = { approval_status: Doc["approval_status"]; approvals: Record<string, string> };
const approvalState = async (id: string) => (await one<ApprovalState>("select approval_status, approvals from docs where id = $1", [id]))!;
export async function requestApproval(id: string, note?: string): Promise<Result<ApprovalState>> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (!d.client_id) throw new Error("Choose the client first.");
    const h = contentHash(d);
    // Asking counts as the asker's own approval of this exact version.
    await q(`update docs set approval_status = 'pending', approval_requested_by = $2, approval_requested_at = now(), approval_note = $3,
             approvals = jsonb_build_object($2::text, $4::text) where id = $1`, [id, me.user_id, str(note, 1000), h]);
    await logDoc(id, "approval_requested", me.user_id, str(note, 1000));
    if (await settleApproval(id)) { touch(d.client_id, id); return ok(await approvalState(id)); }
    const t = totals(d);
    const others = (await approvers()).map((a) => a.user_id).filter((u) => u !== me.user_id);
    await notify(others, "clients", { title: `Approve ${d.number}?`, body: `${me.full_name.split(" ")[0]}: ${d.title}${d.kind !== "contract" ? `, ${fmtMoney(t.total, d.currency)}` : ""}`, url: `/docs/${id}`, tag: `approve-${id}` });
    touch(d.client_id, id);
    return ok(await approvalState(id));
  } catch (e) { return fail(e); }
}
export async function decideApproval(id: string, approve: boolean, note?: string): Promise<Result<ApprovalState>> {
  try {
    const me = await getMe();
    const need = await approvers();
    if (!need.some((a) => a.user_id === me.user_id)) throw new Error("Only Amir and Nouran approve documents.");
    const d = await loadDoc(me, id) as Doc & { approvals?: Record<string, string> };
    const first = me.full_name.split(" ")[0];
    let done = false;
    if (approve) {
      await q(`update docs set approvals = coalesce(approvals, '{}') || jsonb_build_object($2::text, $3::text), approved_by = $2,
               approval_status = case when approval_status = 'none' then 'pending' else approval_status end where id = $1`, [id, me.user_id, contentHash(d)]);
      done = await settleApproval(id);
    } else await q("update docs set approval_status = 'changes', approvals = '{}', approval_note = $2 where id = $1", [id, str(note, 1000) ?? "Needs changes"]);
    await logDoc(id, approve ? "approved" : "approval_changes", me.user_id, str(note, 1000) ?? (approve ? `${first} approved` : null));
    const others = need.map((a) => a.user_id).filter((u) => u !== me.user_id);
    const tell = [...new Set([...others, d.approval_requested_by].filter((u): u is string => !!u && u !== me.user_id))];
    await notify(tell, "clients", approve
      ? (done ? { title: `${d.number} is approved by both`, body: "Ready to send to the client.", url: `/docs/${id}`, tag: `approve-${id}` } : { title: `${first} approved ${d.number}`, body: "It needs your approval too before it can go out.", url: `/docs/${id}`, tag: `approve-${id}` })
      : { title: `${first} asked for changes on ${d.number}`, body: note || "See the note on the document.", url: `/docs/${id}`, tag: `approve-${id}` });
    touch(d.client_id, id);
    return ok(await approvalState(id));
  } catch (e) { return fail(e); }
}
/** Saves a document as a reusable template (Amir only, since templates carry his prices). */
export async function saveAsTemplate(id: string, name: string): Promise<Result<string>> {
  try {
    const me = await getMe();
    if (me.role !== "owner") throw new Error("Only Amir creates templates.");
    const d = await loadDoc(me, id);
    if (d.kind !== "quote") throw new Error("Templates are made from quotes. Contract templates live in Prices & templates.");
    const n = str(name, 120);
    if (!n) throw new Error("Name the template.");
    const r = await one<{ id: string }>(`insert into docs (kind, number, title, language, currency, intro, items, discount, vat_pct, milestones, timeline, terms, status, public_token, is_template, template_name, service, created_by)
      select 'quote', $2, title, language, currency, intro, (select jsonb_agg(case when (i->>'optional')::boolean then i || '{"selected": false}' else i end) from jsonb_array_elements(items) i), 0, vat_pct, milestones, timeline, terms, 'draft', $3, true, $4, service, $5 from docs where id = $1 returning id`,
      [id, `TPL-${Date.now().toString(36).toUpperCase()}`, publicToken(), n, me.user_id]);
    revalidatePath("/docs/settings");
    return ok(r!.id);
  } catch (e) { return fail(e); }
}
export async function newTemplate(language: "en" | "ar"): Promise<Result<string>> {
  try {
    const me = await getMe();
    if (me.role !== "owner") throw new Error("Only Amir creates templates.");
    const co = await company();
    const r = await one<{ id: string }>(`insert into docs (kind, number, title, language, currency, items, milestones, terms, status, public_token, is_template, template_name, created_by)
      values ('quote',$1,$2,$3,'SAR',$4,$5,$6,'draft',$7,true,$2,$8) returning id`,
      [`TPL-${Date.now().toString(36).toUpperCase()}`, language === "ar" ? "قالب جديد" : "New template", language, JSON.stringify([{ name: "", qty: 1, price: 0 }]),
       JSON.stringify([{ label: language === "ar" ? "عند التوقيع" : "On signing", pct: 50 }, { label: language === "ar" ? "عند التسليم" : "On delivery", pct: 50 }]),
       (language === "ar" ? co.default_terms_ar : co.default_terms) ?? null, publicToken(), me.user_id]);
    revalidatePath("/docs/settings");
    return ok(r!.id);
  } catch (e) { return fail(e); }
}
export async function renameTemplate(id: string, name: string): Promise<Result> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (!d.is_template) throw new Error("Not a template.");
    await q("update docs set template_name = $2 where id = $1", [id, str(name, 120) ?? d.template_name]);
    revalidatePath("/docs/settings");
    return ok(undefined);
  } catch (e) { return fail(e); }
}
export async function deleteTemplate(id: string): Promise<Result> {
  try {
    const me = await getMe();
    const d = await loadDoc(me, id);
    if (!d.is_template) throw new Error("Not a template.");
    await q("delete from docs where id = $1 and is_template", [id]);
    revalidatePath("/docs/settings");
    return ok(undefined);
  } catch (e) { return fail(e); }
}
