"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { q, one } from "@/lib/db";
import { sendSystemMail } from "@/lib/mail";
import {
  portalUser, requirePortal, startSession, endSession, checkPassword, hashPassword, issueLinkToken, readLinkToken, useLinkToken, clientIp, siteUrl,
} from "@/lib/portal";
import { docByToken, logDoc, tellTeam, afterAccepted } from "@/lib/biz";
import { totals, fmtMoney, type Doc } from "@/lib/docs";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const ok = <T,>(data: T): Result<T> => ({ ok: true, data });
const bad = (error: string): Result<never> => ({ ok: false, error });
const str = (v: unknown, max = 4000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

// ---------- Sign-in ----------
export async function portalLogin(email: string, password: string): Promise<Result> {
  const e = String(email ?? "").trim().toLowerCase();
  const u = await one<{ id: string; password_hash: string | null; locked_until: string | null; failed_logins: number }>(
    "select id, password_hash, locked_until, failed_logins from portal_users where email = $1 and is_active", [e]);
  if (u?.locked_until && new Date(u.locked_until) > new Date()) return bad("Too many tries. Wait 15 minutes, or use “Forgot your password”.");
  if (!u || !checkPassword(String(password ?? ""), u.password_hash)) {
    if (u) await q("update portal_users set failed_logins = failed_logins + 1, locked_until = case when failed_logins + 1 >= 8 then now() + interval '15 minutes' else null end where id = $1", [u.id]);
    return bad("That email and password don't match.");
  }
  await startSession(u.id);
  return ok(undefined);
}
export async function portalLogout() {
  await endSession();
  redirect("/portal/login");
}
export async function portalForgot(email: string): Promise<Result> {
  const e = String(email ?? "").trim().toLowerCase();
  const u = await one<{ id: string; name: string; language: string }>("select u.id, u.name, c.language from portal_users u join clients c on c.id = u.client_id where u.email = $1 and u.is_active", [e]);
  if (u) {
    const token = await issueLinkToken(u.id, "reset");
    const ar = u.language === "ar";
    await sendSystemMail({
      to: e, rtl: ar, subject: ar ? "إعادة تعيين كلمة المرور" : "Reset your Standouta portal password",
      text: ar ? `مرحبًا ${u.name.split(" ")[0]}،\n\nاستخدم الرابط أدناه لتعيين كلمة مرور جديدة. الرابط صالح لمدة ساعتين. إن لم تطلب ذلك، تجاهل هذه الرسالة.` : `Hi ${u.name.split(" ")[0]},\n\nUse the link below to set a new password. It works for 2 hours. If you didn't ask for this, you can ignore this email.`,
      cta: { url: `${siteUrl()}/portal/set-password?token=${token}`, label: ar ? "تعيين كلمة مرور جديدة" : "Set a new password" },
    }).catch(() => null);
  }
  return ok(undefined); // same answer either way, so the form doesn't reveal who has access
}
export async function portalSetPassword(token: string, password: string): Promise<Result> {
  const pw = String(password ?? "");
  if (pw.length < 10) return bad("Use at least 10 characters.");
  const t = await readLinkToken(token);
  if (!t) return bad("This link has expired or was already used. Ask us for a new one, or use “Forgot your password”.");
  const used = await useLinkToken(token);
  if (!used) return bad("This link was already used.");
  await q("update portal_users set password_hash = $2, failed_logins = 0, locked_until = null where id = $1", [used.portal_user_id, hashPassword(pw)]);
  await q("delete from portal_sessions where portal_user_id = $1", [used.portal_user_id]);
  await startSession(used.portal_user_id);
  return ok(undefined);
}

// ---------- Requests ----------
export async function portalNewRequest(r: { project_id?: string | null; kind: string; title: string; body: string; links?: string; priority?: string }): Promise<Result<string>> {
  const u = await requirePortal();
  const title = str(r.title, 200), body = str(r.body, 6000);
  if (!title || !body) return bad("Add a short title and describe what you need.");
  const links = (r.links ?? "").split(/\s+/).map((x) => x.trim()).filter((x) => /^https:\/\//i.test(x)).slice(0, 10);
  const project = r.project_id ? await one<{ id: string; account_manager_id: string | null; name: string }>("select id, account_manager_id, name from projects where id = $1 and client_id = $2", [r.project_id, u.client_id]) : null;
  const kind = ["edit", "question", "new_work", "bug"].includes(r.kind) ? r.kind : "edit";
  const priority = ["low", "normal", "urgent"].includes(r.priority ?? "") ? r.priority : "normal";
  const am = project?.account_manager_id ?? (await one<{ account_manager_id: string | null }>("select account_manager_id from clients where id = $1", [u.client_id]))?.account_manager_id ?? null;
  const t = am ? await one<{ id: string }>("insert into tasks (title, notes, assignee_id, project_id, priority, due_at) values ($1,$2,$3,$4,$5, now() + interval '2 days') returning id",
    [`${u.client_name}: ${title}`.slice(0, 200), body, am, project?.id ?? null, priority === "urgent" ? 1 : 3]) : null;
  const row = await one<{ id: string }>("insert into client_requests (client_id, project_id, portal_user_id, kind, title, body, links, priority, task_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
    [u.client_id, project?.id ?? null, u.id, kind, title, body, links, priority, t?.id ?? null]);
  await tellTeam(u.client_id, { title: `${u.client_name}: new ${kind === "question" ? "question" : "request"}${priority === "urgent" ? " (urgent)" : ""}`, body: title, url: `/clients/${u.client_id}?tab=requests`, tag: `req-${row!.id}` }, [am]);
  revalidatePath("/portal"); revalidatePath("/portal/requests");
  return ok(row!.id);
}
export async function portalComment(requestId: string, body: string): Promise<Result> {
  const u = await requirePortal();
  const text = str(body, 4000);
  if (!text) return bad("Write a message first.");
  const r = await one<{ title: string; status: string }>("select title, status from client_requests where id = $1 and client_id = $2", [requestId, u.client_id]);
  if (!r) return bad("That request isn't available.");
  await q("insert into request_comments (request_id, portal_user_id, body) values ($1,$2,$3)", [requestId, u.id, text]);
  await q("update client_requests set status = case when status in ('waiting_client','done') then 'open' else status end, updated_at = now() where id = $1", [requestId]);
  await tellTeam(u.client_id, { title: `${u.client_name} replied`, body: `${r.title}: ${text.slice(0, 120)}`, url: `/clients/${u.client_id}?tab=requests`, tag: `req-${requestId}` });
  revalidatePath(`/portal/requests/${requestId}`);
  return ok(undefined);
}

// ---------- Meetings ----------
export async function portalRequestMeeting(m: { topic: string; details?: string; mode: string; options: string[]; minutes?: number; project_id?: string | null }): Promise<Result> {
  const u = await requirePortal();
  const topic = str(m.topic, 200);
  if (!topic) return bad("What would you like to talk about?");
  const opts = (m.options ?? []).map((x) => new Date(x)).filter((d) => !isNaN(+d) && +d > Date.now() + 30 * 6e4).slice(0, 3);
  if (!opts.length) return bad("Suggest at least one time in the future.");
  const project = m.project_id ? await one<{ id: string }>("select id from projects where id = $1 and client_id = $2", [m.project_id, u.client_id]) : null;
  await q("insert into meeting_requests (client_id, portal_user_id, project_id, topic, details, mode, options, minutes) values ($1,$2,$3,$4,$5,$6,$7,$8)",
    [u.client_id, u.id, project?.id ?? null, topic, str(m.details, 2000), ["online", "in_person", "phone"].includes(m.mode) ? m.mode : "online", opts, [15, 30, 45, 60].includes(Number(m.minutes)) ? Number(m.minutes) : 30]);
  await tellTeam(u.client_id, { title: `${u.client_name} asked for a meeting`, body: topic, url: `/clients/${u.client_id}?tab=meetings` });
  revalidatePath("/portal/meetings");
  return ok(undefined);
}
export async function portalCancelMeeting(id: string): Promise<Result> {
  const u = await requirePortal();
  const m = await one<{ event_id: string | null; topic: string }>("update meeting_requests set status = 'cancelled' where id = $1 and client_id = $2 and status in ('requested','confirmed') returning event_id, topic", [id, u.client_id]);
  if (!m) return bad("That meeting can't be cancelled.");
  if (m.event_id) await q("delete from events where id = $1", [m.event_id]);
  await tellTeam(u.client_id, { title: `${u.client_name} cancelled a meeting`, body: m.topic, url: `/clients/${u.client_id}?tab=meetings` });
  revalidatePath("/portal/meetings");
  return ok(undefined);
}

// ---------- Documents opened from an emailed link or the portal ----------
async function signer(doc: Doc) {
  const u = await portalUser();
  return u && u.client_id === doc.client_id ? u : null;
}
export async function acceptDoc(token: string, a: { name: string; title?: string; selected?: number[]; agree: boolean }): Promise<Result> {
  const d = await docByToken(token);
  if (!d || !["quote", "contract"].includes(d.kind)) return bad("This document isn't available.");
  if (["accepted", "signed", "declined"].includes(d.status)) return bad(d.status === "declined" ? "This quote was declined. Ask us for a new one." : "This was already accepted.");
  if (d.status === "draft") return bad("This document isn't ready yet.");
  if (d.kind === "quote" && d.due_date && new Date(d.due_date + "T23:59:59+03:00") < new Date()) return bad("This quote has expired. Ask us to renew it.");
  const name = str(a.name, 120);
  if (!name || name.length < 3) return bad("Type your full name.");
  if (!a.agree) return bad("Tick the box to confirm.");
  const ip = await clientIp();
  const pu = await signer(d);
  let items = d.items;
  if (d.kind === "quote") {
    const sel = new Set((a.selected ?? []).map(Number));
    items = d.items.map((it, i) => (it.optional ? { ...it, selected: sel.has(i) } : it));
  }
  const status = d.kind === "quote" ? "accepted" : "signed";
  const upd = await one<Doc>(`update docs set items = $2, status = $3, accepted_at = now(), accepted_name = $4, accepted_title = $5, accepted_ip = $6 where id = $1 and status in ('sent','viewed') returning *`,
    [d.id, JSON.stringify(items), status, name, str(a.title, 120), ip]);
  if (!upd) return bad("This document changed. Reload the page and try again.");
  const total = fmtMoney(totals(upd).total, upd.currency);
  await logDoc(d.id, status, null, `${name}${a.title ? `, ${a.title}` : ""}${pu ? ` (portal: ${pu.email})` : ""}${ip ? ` from ${ip}` : ""}${d.kind === "quote" ? `. Total ${total}` : ""}`, name);
  await afterAccepted(upd, d.created_by);
  const cl = await one<{ name: string }>("select name from clients where id = $1", [d.client_id]);
  await tellTeam(d.client_id, { title: `${cl?.name ?? "A client"} ${status === "accepted" ? "accepted" : "signed"} ${d.number}`, body: `${name}${d.kind === "quote" ? `, ${total}` : ""}`, url: `/docs/${d.id}`, tag: `doc-${d.id}` }, [d.created_by]);
  revalidatePath(`/d/${token}`);
  return ok(undefined);
}
export async function respondToDoc(token: string, r: { kind: "changes" | "decline"; message: string; name?: string }): Promise<Result> {
  const d = await docByToken(token);
  if (!d || d.status === "draft") return bad("This document isn't available.");
  if (["accepted", "signed", "paid"].includes(d.status)) return bad("This was already accepted. Write to us instead.");
  const text = str(r.message, 4000);
  if (!text) return bad("Tell us what you'd like changed.");
  const pu = await signer(d);
  const who = pu?.name ?? str(r.name, 120) ?? "The client";
  if (r.kind === "decline" && d.kind === "quote") {
    await q("update docs set status = 'declined', declined_reason = $2 where id = $1", [d.id, text]);
    await logDoc(d.id, "declined", null, text, who);
  } else {
    await logDoc(d.id, "changes_requested", null, text, who);
    if (d.client_id) await q("insert into client_requests (client_id, portal_user_id, kind, title, body, doc_id) values ($1,$2,'edit',$3,$4,$5)",
      [d.client_id, pu?.id ?? null, `Changes to ${d.number}`, `${who}: ${text}`, d.id]);
  }
  await tellTeam(d.client_id, { title: `${who} ${r.kind === "decline" ? "declined" : "asked for changes to"} ${d.number}`, body: text.slice(0, 140), url: `/docs/${d.id}`, tag: `doc-${d.id}` }, [d.created_by]);
  revalidatePath(`/d/${token}`);
  return ok(undefined);
}
