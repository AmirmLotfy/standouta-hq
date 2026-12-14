import { q, one } from "@/lib/db";
import { generateEmail, type EmailBrief } from "@/lib/ai";
import { getConfig } from "@/lib/secrets";
import { langOf } from "@/lib/format";
import { CHECKS } from "@/lib/types";

export type Lang = "ar" | "en";
export type Tone = "warm" | "direct" | "bold";

/** Each person's own settings for writing to prospects and for the prospects list (members.prefs, edited on Settings). */
export type OutreachPrefs = {
  email_language: Lang;
  tone: Tone;
  sign_name_ar: string;   // how they sign Arabic emails, e.g. شهد
  sign_title_ar: string;  // their title in Arabic
  writer_notes: string;   // how they like their emails written
  auto_follow_up: boolean;
  list_view: "table" | "board" | "cards";
  hide_finished: boolean; // hide Lost, Invalid and No need from the prospects list unless asked for
};
export const DEFAULT_PREFS: OutreachPrefs = {
  email_language: "ar", tone: "warm", sign_name_ar: "", sign_title_ar: "", writer_notes: "",
  auto_follow_up: true, list_view: "table", hide_finished: false,
};
const pick = <T extends string>(v: unknown, ok: readonly T[], d: T): T => (ok.includes(v as T) ? (v as T) : d);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function prefsOf(raw: unknown): OutreachPrefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    email_language: pick(r.email_language, ["ar", "en"] as const, DEFAULT_PREFS.email_language),
    tone: pick(r.tone, ["warm", "direct", "bold"] as const, DEFAULT_PREFS.tone),
    sign_name_ar: text(r.sign_name_ar, 60),
    sign_title_ar: text(r.sign_title_ar, 80),
    writer_notes: text(r.writer_notes, 600),
    auto_follow_up: r.auto_follow_up !== false,
    list_view: pick(r.list_view, ["table", "board", "cards"] as const, DEFAULT_PREFS.list_view),
    hide_finished: r.hide_finished === true,
  };
}
export async function prefsFor(userId: string) {
  const r = await one<{ prefs: unknown }>("select prefs from members where user_id = $1", [userId]);
  return prefsOf(r?.prefs);
}

/** Stages where the work with a company is over; the list can hide them. */
export const FINISHED = ["lost", "invalid", "no_need"] as const;

/** The language this prospect's email should be in: what the person chose for it before, else their own default. */
export function languageFor(research: { language?: string | null; updated_by?: string | null } | null, prefs: OutreachPrefs): Lang {
  // Research brought over from the earlier tools was saved as English by default, so it says nothing about a choice.
  if (research?.updated_by && (research.language === "ar" || research.language === "en")) return research.language;
  return prefs.email_language;
}

type Sender = { user_id: string; full_name: string; title: string | null; prefs: OutreachPrefs };
export async function senderById(userId: string): Promise<Sender | null> {
  const m = await one<{ user_id: string; full_name: string; title: string | null; prefs: unknown }>("select user_id, full_name, title, prefs from members where user_id = $1", [userId]);
  return m ? { ...m, prefs: prefsOf(m.prefs) } : null;
}
async function teamRules() {
  const r = await one<{ value: unknown }>("select value from settings where key = 'writer_rules'");
  return typeof r?.value === "string" && r.value.trim() ? r.value.trim() : null;
}

/** Everything the writer needs for one email, in the language given. */
export async function briefFor(sender: Sender, prospectId: string, o: { kind: EmailBrief["kind"]; language: Lang; tone?: Tone; extra?: string | null; step?: number; previousEmail?: { subject: string; body: string } | null }) {
  const p = await one("select * from prospects where id = $1", [prospectId]);
  if (!p) throw new Error("Prospect not found");
  const r = await one("select * from research where prospect_id = $1", [prospectId]);
  const c = await one("select * from contacts where prospect_id = $1 order by is_primary desc, created_at limit 1", [prospectId]);
  const checks = (r?.checks ?? {}) as Record<string, boolean>;
  const first = sender.full_name.split(" ")[0];
  const ar = o.language === "ar";
  const brief: EmailBrief = {
    kind: o.kind, step: o.step, extra: o.extra ?? null, previousEmail: o.previousEmail ?? null,
    language: o.language, tone: o.tone ?? sender.prefs.tone,
    company: p.company, website: p.website, industry: p.industry, city: p.city,
    contactName: c?.name, contactTitle: c?.title,
    findings: [...CHECKS.filter((x) => checks[x.key]).map((x) => x.label), ...(p.main_pain && !r ? [p.main_pain] : [])],
    notes: r?.notes ?? null,
    offers: r?.opportunities?.length ? r.opportunities : p.suggested_services,
    senderName: ar && sender.prefs.sign_name_ar ? sender.prefs.sign_name_ar : first,
    senderTitle: ar && sender.prefs.sign_title_ar ? sender.prefs.sign_title_ar : sender.title,
    teamRules: await teamRules(),
    personalNotes: sender.prefs.writer_notes || null,
  };
  return { brief, p };
}

/** The next company in this person's own list that still needs a first email: researched ones first, then the best fits with an email address. */
export async function nextInQueue(userId: string, notId: string | null = null) {
  const row = await one<{ id: string; company: string; left: number }>(`
    with mine as (
      select p.id, p.company, p.stage, p.is_hero, p.fit_class,
        (coalesce(array_length(p.emails, 1), 0) > 0 or exists (select 1 from contacts c where c.prospect_id = p.id and c.email is not null)) as has_email
      from prospects p
      where p.owner_id = $1 and p.stage in ('new', 'researched') and p.do_not_contact is null)
    select id, company, (select count(*)::int from mine) as left from mine
    where id is distinct from $2::uuid
    order by (stage = 'researched') desc, is_hero desc, has_email desc, fit_class desc nulls last, company
    limit 1`, [userId, notId]);
  return row;
}

/**
 * Writes a queued follow-up again in the language of the first email that went out, keeping its place and date.
 * Used by the "Rewrite" button and by the sync for follow-ups marked lang_fix.
 */
export async function rewriteFollowUp(emailId: string) {
  const e = await one<{ id: string; prospect_id: string; sender_id: string | null; step: number; status: string }>(
    "select id, prospect_id, sender_id, step, status from emails where id = $1", [emailId]);
  if (!e || e.status !== "scheduled") throw new Error("That follow-up has already gone or was cancelled.");
  if (!(await getConfig()).anthropicKey) throw new Error("The email writer isn't connected yet.");
  const thread = await q<{ step: number; subject: string; body: string }>(
    `select step, subject, body from emails where prospect_id = $1 and direction = 'out' and status in ('sent', 'scheduled') and step < $2
     order by step, coalesce(sent_at, scheduled_at)`, [e.prospect_id, e.step]);
  const first = thread.find((t) => t.step === 0);
  if (!first) throw new Error("The first email to this company isn't there, so there's nothing to follow.");
  const sender = e.sender_id ? await senderById(e.sender_id) : null;
  if (!sender) throw new Error("The person who sent the first email isn't on the team any more.");
  const language = langOf(`${first.subject}\n${first.body}`);
  const prev = thread[thread.length - 1];
  const { brief } = await briefFor(sender, e.prospect_id, { kind: "follow_up", step: e.step, language, previousEmail: { subject: prev.subject, body: prev.body } });
  const fu = await generateEmail(brief);
  await q("update emails set body = $2, ai_model = $3, lang_fix = false where id = $1 and status = 'scheduled'", [e.id, fu.body, fu.model]);
  return { body: fu.body, language };
}
