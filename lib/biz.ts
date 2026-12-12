import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { q, one } from "@/lib/db";
import { notify } from "@/lib/push";
import { sendSystemMail } from "@/lib/mail";
import { siteUrl } from "@/lib/portal";
import type { Company, Doc, DocClient, DocKind } from "@/lib/docs";
import { KIND_LABEL, totals, currencyFor } from "@/lib/docs";

export async function company(): Promise<Company> {
  const r = await one<{ value: Company }>("select value from settings where key = 'company'");
  return r?.value ?? { brand: "Standouta", legal_name: "Frameless" };
}

/** Q-2026-001, INV-2026-001, C-2026-001. Counts per kind per year. */
export async function nextNumber(kind: DocKind) {
  const year = Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Africa/Cairo" }).format(new Date()));
  const r = await one<{ n: number }>(
    `insert into doc_counters (kind, year, n) values ($1,$2,1) on conflict (kind, year) do update set n = doc_counters.n + 1 returning n`, [kind, year]);
  return `${KIND_LABEL[kind].prefix}-${year}-${String(r!.n).padStart(3, "0")}`;
}
export const publicToken = () => crypto.randomBytes(18).toString("base64url");

/** Fingerprint of everything the client would see. An approval holds only while this stays the same. */
export function contentHash(d: Pick<Doc, "title" | "intro" | "items" | "discount" | "vat_pct" | "currency" | "milestones" | "timeline" | "terms" | "body" | "due_date" | "client_id" | "language">) {
  const v = [d.title, d.intro ?? "", d.items, Number(d.discount), Number(d.vat_pct), d.currency, d.milestones, d.timeline, d.terms ?? "", d.body ?? "", d.due_date ? String(d.due_date).slice(0, 10) : "", d.client_id ?? "", d.language];
  return crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");
}

export type ClientRow = {
  id: string; name: string; legal_name: string | null; prospect_id: string | null; website: string | null; industry: string | null; country: string; city: string | null;
  address: string | null; vat_number: string | null; cr_number: string | null; currency: string; language: "en" | "ar"; status: string; account_manager_id: string | null; notes: string | null;
};
export type Contact = { id: string; client_id: string; name: string; title: string | null; email: string | null; phone: string | null; is_primary: boolean; signs_contracts: boolean };

export const getClient = (id: string) => one<ClientRow>("select * from clients where id = $1", [id]);
export const contactsOf = (clientId: string) => q<Contact>("select * from client_contacts where client_id = $1 order by is_primary desc, created_at", [clientId]);

export function docClient(c: ClientRow | null, contact?: Contact | null): DocClient | null {
  if (!c) return null;
  return { name: c.name, legal_name: c.legal_name, address: c.address, city: c.city, country: c.country, vat_number: c.vat_number, cr_number: c.cr_number, contact: contact ? [contact.name, contact.title].filter(Boolean).join(", ") : null };
}

export async function docByToken(token: string) {
  if (!/^[\w-]{16,64}$/.test(token)) return null;
  return one<Doc>("select * from docs where public_token = $1 and status <> 'void'", [token]);
}

export async function logDoc(docId: string, kind: string, actor: string | null, note?: string | null, actorLabel?: string | null) {
  await q("insert into doc_events (doc_id, kind, actor_id, actor_label, note) values ($1,$2,$3,$4,$5)", [docId, kind, actor, actorLabel ?? null, note ?? null]);
}

/** The people on the team who should hear about a client: its account manager, the doc's author and the leads. */
export async function clientWatchers(clientId: string | null, extra: (string | null)[] = []) {
  const leads = await q<{ user_id: string }>("select user_id from members where is_active and role in ('owner','manager')");
  const am = clientId ? (await one<{ account_manager_id: string | null }>("select account_manager_id from clients where id = $1", [clientId]))?.account_manager_id : null;
  return [...new Set([am, ...extra, ...leads.map((l) => l.user_id)].filter(Boolean) as string[])];
}
export async function tellTeam(clientId: string | null, msg: { title: string; body: string; url: string; tag?: string }, extra: (string | null)[] = []) {
  await notify(await clientWatchers(clientId, extra), "clients", msg);
}

/** Emails every active portal user of a client. Never throws: a failed email must not undo the action. */
export async function emailClientUsers(clientId: string, o: { subject: string; text: string; ctaPath: string; ctaLabel: string; skipUserId?: string | null }) {
  try {
    const c = await one<{ language: string; am_name: string | null; am_email: string | null }>(
      `select c.language, m.full_name am_name, coalesce(m.send_as, m.email) am_email from clients c left join members m on m.user_id = c.account_manager_id where c.id = $1`, [clientId]);
    const users = await q<{ id: string; email: string; name: string }>("select id, email, name from portal_users where client_id = $1 and is_active and password_hash is not null", [clientId]);
    for (const u of users) {
      if (u.id === o.skipUserId) continue;
      await sendSystemMail({
        to: u.email, subject: o.subject, text: `${c?.language === "ar" ? "مرحبًا" : "Hi"} ${u.name.split(" ")[0]},\n\n${o.text}`,
        fromName: c?.am_name ? `${c.am_name} at Standouta` : "Standouta", replyTo: c?.am_email, rtl: c?.language === "ar",
        cta: { url: siteUrl() + o.ctaPath, label: o.ctaLabel },
      });
    }
    return users.length;
  } catch { return 0; }
}

/** What we know about a client or prospect, for Claude. */
export async function clientContext(clientId: string | null, prospectId: string | null) {
  const out: string[] = [];
  const c = clientId ? await getClient(clientId) : null;
  const pid = prospectId ?? c?.prospect_id ?? null;
  if (c) out.push([c.industry, c.city, c.country].filter(Boolean).join(", "), c.website ? `Website: ${c.website}` : "", c.notes ?? "");
  if (pid) {
    const p = await one<{ industry: string | null; city: string | null; website: string | null; services: string[] | null }>("select industry, city, website, services from prospects where id = $1", [pid]);
    if (p && !c) out.push([p.industry, p.city].filter(Boolean).join(", "), p.website ? `Website: ${p.website}` : "");
    if (p?.services?.length) out.push(`Services we flagged for them: ${p.services.join(", ")}`);
    const r = await one<{ checks: Record<string, boolean> | null; notes: string | null; opportunities: string[] | null }>("select checks, notes, opportunities from research where prospect_id = $1", [pid]).catch(() => null);
    if (r) {
      const { CHECKS } = await import("@/lib/types");
      const found = CHECKS.filter((k) => r.checks?.[k.key]).map((k) => k.label);
      if (found.length) out.push(`Research findings: ${found.join("; ")}`);
      if (r.opportunities?.length) out.push(`Opportunities: ${r.opportunities.join(", ")}`);
      if (r.notes) out.push(`Research notes: ${r.notes}`);
    }
    const n = await q<{ body: string }>("select body from notes where prospect_id = $1 order by pinned desc, created_at desc limit 5", [pid]).catch(() => []);
    for (const x of n) out.push(`Team note: ${x.body}`);
  }
  return out.filter((x) => x && x.trim()).map((x) => x.slice(0, 600));
}

const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
export async function ensureClientFor(prospectId: string, by: string) {
  const ex = await one<{ id: string }>("select id from clients where prospect_id = $1", [prospectId]);
  if (ex) return ex.id;
  const p = await one<{ company: string; website: string | null; industry: string | null; city: string | null; country: string | null; emails: string[] | null; phones: string[] | null; owner_id: string | null }>(
    "select company, website, industry, city, country, emails, phones, owner_id from prospects where id = $1", [prospectId]);
  if (!p) throw new Error("That prospect no longer exists.");
  const country = (p.country ?? "SA").toUpperCase().slice(0, 2);
  const lang = /[؀-ۿ]/.test(p.company) ? "ar" : "en";
  // A prospect becomes a "not signed yet" client; accepting a quote makes it active.
  const r = await one<{ id: string }>(`insert into clients (name, website, industry, country, city, currency, language, account_manager_id, created_by, prospect_id, status)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'lead') on conflict (prospect_id) do update set name = excluded.name returning id`,
    [p.company, p.website, p.industry, country, p.city, currencyFor(country), lang, p.owner_id, by, prospectId]);
  const emails = (p.emails ?? []).filter(emailOk).slice(0, 3);
  for (const [i, e] of emails.entries())
    await q("insert into client_contacts (client_id, name, email, phone, is_primary) values ($1,$2,$3,$4,$5)", [r!.id, e.split("@")[0], e, i === 0 ? p.phones?.[0] ?? null : null, i === 0]);
  revalidatePath("/clients");
  return r!.id;
}


/** Quote accepted: prospect becomes won, a project and a draft contract appear. Shared with the client's own Accept. */
export async function afterAccepted(d: Doc, by: string | null) {
  if (d.kind === "quote" && d.prospect_id) {
    const r = await one<{ company: string; owner_id: string | null }>("update prospects set stage = 'won' where id = $1 and stage <> 'won' returning company, owner_id", [d.prospect_id]);
    if (r) {
      const pts = (await one<{ v: number }>("select (value->>'won')::int v from settings where key = 'points'"))?.v ?? 0;
      await q("insert into activities (prospect_id, actor_id, kind, points, meta) values ($1,$2,'won',$3,$4)", [d.prospect_id, r.owner_id ?? by, pts, { doc: d.number }]);
      const team = await q<{ user_id: string }>("select user_id from members where is_active");
      await notify(team.map((t) => t.user_id), "wins", { title: `${r.company} said yes`, body: `Quote ${d.number} was accepted.`, url: `/docs/${d.id}` });
    }
  }
  if (d.kind === "quote" && d.client_id) {
    await q("update clients set status = 'active' where id = $1 and status in ('lead','paused','past')", [d.client_id]);
    const has = await one<{ id: string }>("select id from projects where client_id = $1 and name = $2", [d.client_id, d.title]);
    if (!has && !d.project_id) {
      const cl = await getClient(d.client_id);
      const p = await one<{ id: string }>("insert into projects (client_id, prospect_id, name, summary, account_manager_id, value, currency) values ($1,$2,$3,$4,$5,$6,$7) returning id",
        [d.client_id, d.prospect_id, d.title, d.intro, cl?.account_manager_id ?? d.created_by, totals(d).total, d.currency]);
      for (const [i, ph] of (d.timeline ?? []).entries()) await q("insert into project_milestones (project_id, title, sort) values ($1,$2,$3)", [p!.id, ph.phase, i + 1]);
      await q("update docs set project_id = $2 where id = $1", [d.id, p!.id]);
    }
  }
}


export type TemplateOpt = { id: string; name: string; language: "en" | "ar"; service: string | null; items: number; priced: boolean; intro: string | null };
export async function templateLists() {
  const [templates, contractTemplates] = await Promise.all([
    q<TemplateOpt>(`select id, coalesce(template_name, title) as name, language, service, jsonb_array_length(items) items,
      not exists (select 1 from jsonb_array_elements(items) i where coalesce((i->>'price')::numeric, 0) = 0 and not coalesce((i->>'optional')::boolean, false)) priced, intro
      from docs where is_template order by language, service nulls last, name`),
    q<{ id: string; name: string; language: "en" | "ar"; is_default: boolean }>("select id, name, language, is_default from contract_templates order by language, is_default desc, name"),
  ]);
  return { templates, contractTemplates };
}
