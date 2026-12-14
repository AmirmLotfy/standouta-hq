import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

import { getConfig } from "@/lib/secrets";

async function claude() {
  const key = (await getConfig()).anthropicKey;
  if (!key) throw new Error("api_key missing: The email writer isn't connected yet.");
  return new Anthropic({ apiKey: key });
}

/** Quick check used by the Connections page. */
export async function testClaude(key: string) {
  const r = await new Anthropic({ apiKey: key }).messages.create({ model: OUTREACH_MODEL, max_tokens: 16, messages: [{ role: "user", content: "Reply with OK." }] });
  return r.content.some((b) => b.type === "text");
}
export const OUTREACH_MODEL = "claude-sonnet-5-5";
const FALLBACK_MODEL = "claude-sonnet-5";

const Email = z.object({
  subject: z.string(),
  body: z.string(),
});
export type GeneratedEmail = z.infer<typeof Email> & { model: string };

export type EmailBrief = {
  kind: "first" | "follow_up";
  step?: number;
  language: "en" | "ar";
  company: string;
  website?: string | null;
  industry?: string | null;
  city?: string | null;
  contactName?: string | null;
  contactTitle?: string | null;
  findings: string[];      // what the researcher saw
  notes?: string | null;   // researcher's free notes
  offers: string[];        // services chosen to propose
  senderName: string;      // as it should appear in the sign-off, in the email's language
  senderTitle?: string | null;
  previousEmail?: { subject: string; body: string } | null;
  tone?: "warm" | "direct" | "bold";
  extra?: string | null;   // "make it shorter", "mention Ramadan" ...
  teamRules?: string | null;     // rules Amir or Nouran set for every email (Team page)
  personalNotes?: string | null; // how this sender likes to write (their Settings)
};

const SYSTEM = `You write cold outreach emails for Standouta (standouta.com), a digital studio from Cairo that serves brands in Saudi Arabia and Egypt: websites, e-commerce, mobile apps, AI automation, SaaS, branding, social media design, content, marketing strategy and media buying.

Write like a sharp senior strategist who actually looked at the prospect's business, never like a template.
- Language: write the subject and the whole body in the language the brief names, and only that language. The findings, notes, team rules and earlier emails may be in another language; that never changes the language you write in. Brand names, product names and web addresses stay as they are.
- Open with one specific observation about their business taken from the findings. No flattery, no "I hope this finds you well".
- Tie that observation to one clear business outcome (more bookings, more online orders, stronger brand recall), then name only the offers given.
- One low-effort ask: a 15-minute call or permission to send a short concept. No attachments promised unless the notes say so.
- 70 to 130 words for a first email, 40 to 80 for a follow-up. Short paragraphs. Plain text, no markdown, no emojis.
- Subject: under 7 words, specific to them, no clickbait.
- Arabic emails: Modern Standard Arabic with a natural Gulf-friendly business tone when the prospect is in Saudi Arabia, Egyptian-friendly MSA for Egypt. Right-to-left text only, no transliteration.
- Tone: warm is friendly and human; direct is brief and businesslike; bold is confident and opinionated, with one striking idea. Never rude.
- Never invent facts, numbers, clients or results that are not in the brief.
- End with the sign-off lines exactly as the brief gives them.
- A follow-up must add one new angle or a tiny idea, refer back briefly, and stay polite. Never guilt-trip.`;

const LANG_NAME = { ar: "Arabic", en: "English" } as const;
type Turn = { role: "user" | "assistant"; content: string };

function render(b: EmailBrief) {
  const lang = LANG_NAME[b.language];
  return [
    `Language: ${lang}. Write the subject and the whole body in ${lang}.`,
    `Write a ${b.kind === "first" ? "first cold email" : `follow-up #${b.step ?? 1}`}.`,
    `Company: ${b.company}${b.website ? ` (${b.website})` : ""}`,
    b.industry && `Industry: ${b.industry}`,
    b.city && `Location: ${b.city}`,
    b.contactName && `Recipient: ${b.contactName}${b.contactTitle ? `, ${b.contactTitle}` : ""}`,
    `What we found: ${b.findings.length ? b.findings.join("; ") : "nothing specific yet"}`,
    b.notes && `Researcher notes: ${b.notes}`,
    `Offer: ${b.offers.join(", ") || "a website and digital presence review"}`,
    `Sign-off lines:\n${b.senderName}${b.senderTitle ? `\n${b.senderTitle}` : ""}\nStandouta`,
    `Tone: ${b.tone ?? "warm"}`,
    b.teamRules && `Team rules for every email: ${b.teamRules}`,
    b.personalNotes && `How the sender likes to write: ${b.personalNotes}`,
    b.previousEmail && `Previous email we sent:\nSubject: ${b.previousEmail.subject}\n${b.previousEmail.body}`,
    b.extra && `Extra instruction from the sender: ${b.extra}`,
    `Remember: the whole email, subject included, must be in ${lang}.`,
  ].filter(Boolean).join("\n");
}

/** Mostly Arabic letters means Arabic, so an English email that names an Arabic company still counts as English. */
function langOfText(s: string): "ar" | "en" {
  const ar = (s.match(/[\u0600-\u06FF]/g) ?? []).length;
  const la = (s.match(/[A-Za-z]/g) ?? []).length;
  return ar > la ? "ar" : "en";
}

export async function generateEmail(brief: EmailBrief): Promise<GeneratedEmail> {
  const client = await claude();
  const lang = LANG_NAME[brief.language];
  for (const model of [OUTREACH_MODEL, FALLBACK_MODEL]) {
    const ask = (messages: Turn[]) => client.messages.parse({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Email) },
      messages,
    });
    const first: Turn = { role: "user", content: render(brief) };
    const res = await ask([first]);
    if (res.stop_reason === "refusal") continue; // retry once on the previous Sonnet
    if (!res.parsed_output) throw new Error("The writer returned no email. Try again.");
    let out = res.parsed_output;
    // The language the person picked is not a suggestion: check the result, and ask once more if it came back in the other one.
    if (langOfText(`${out.subject}\n${out.body}`) !== brief.language) {
      const again = await ask([first, { role: "assistant", content: JSON.stringify(out) }, { role: "user", content: `That email is not in ${lang}. Write the same email again, subject and body, entirely in ${lang}.` }]);
      if (!again.parsed_output || langOfText(`${again.parsed_output.subject}\n${again.parsed_output.body}`) !== brief.language)
        throw new Error(`The writer didn't manage it in ${lang} this time. Tap Write again.`);
      out = again.parsed_output;
    }
    return { ...out, model };
  }
  throw new Error("The writer declined this request. Edit the notes and try again.");
}

// ---------- Quotes, invoices and contracts ----------
const DocDraft = z.object({
  title: z.string(),
  intro: z.string(),
  items: z.array(z.object({
    name: z.string(),
    description: z.string(),
    qty: z.number(),
    unit: z.string(),
    price: z.number(),
    optional: z.boolean(),
  })),
  timeline: z.array(z.object({ phase: z.string(), duration: z.string(), details: z.string() })),
  milestones: z.array(z.object({ label: z.string(), pct: z.number() })),
  terms: z.string(),
  questions: z.array(z.string()),
});
export type DocDraftOut = z.infer<typeof DocDraft>;

export type DocBrief = {
  kind: "quote" | "invoice";
  language: "en" | "ar";
  currency: string;
  client: string;
  clientContext: string[];       // research findings, notes, industry, city
  ask: string;                   // what the team typed: needs, budget, timing
  catalog: { name: string; name_ar?: string | null; unit: string; price: number | null; currency: string; description?: string | null }[];
  defaultTerms?: string | null;
};

const DOC_SYSTEM = `You prepare commercial proposals for Standouta (standouta.com), a digital studio owned by Frameless, an Egyptian company. Clients are brands in Saudi Arabia and Egypt.

Turn the team's brief into a clear, persuasive, honest quotation.
- Use the catalog names for line items when they fit, and the catalog price when it is set and in the same currency. If a price is not set and the brief gives no budget, use 0 and add a question asking for the price. Never invent a price the brief or catalog doesn't support, except splitting a budget the brief gives across items.
- Break big services into concrete deliverables in each item's description (pages, screens, posts per month, revisions), so the client sees exactly what they get.
- Put nice-to-have extras the brief hints at as optional items (optional: true) so the client can add them.
- intro: 2 to 4 sentences that show you understood the client's goal and say what this proposal delivers. No flattery, no filler.
- timeline: realistic phases (discovery, design, build, launch...) with durations.
- milestones: a payment schedule whose pct values add up to exactly 100.
- terms: short bullet-style lines (one per line, no symbols) covering revisions, what the client provides, what's out of scope, validity. Build on the default terms if given.
- questions: anything the team must confirm before sending (missing prices, scope doubts). Empty if none.
- Write everything in the requested language. Arabic: Modern Standard Arabic, professional, right-to-left, no transliteration.
- Never invent facts about the client, results, or past clients.`;

export async function draftDoc(b: DocBrief): Promise<DocDraftOut & { model: string }> {
  const client = await claude();
  const prompt = [
    `Prepare a ${b.kind === "invoice" ? "invoice (items only; timeline may be empty)" : "quotation"} in ${b.language === "ar" ? "Arabic" : "English"}, currency ${b.currency}.`,
    `Client: ${b.client}`,
    b.clientContext.length ? `What we know about them:\n- ${b.clientContext.join("\n- ")}` : "",
    `Team's brief:\n${b.ask}`,
    `Catalog:\n${b.catalog.map((c) => `- ${b.language === "ar" && c.name_ar ? c.name_ar : c.name} (per ${c.unit})${c.price != null ? `: ${c.price} ${c.currency}` : ": price not set"}${c.description ? ` — ${c.description}` : ""}`).join("\n")}`,
    b.defaultTerms ? `Default terms:\n${b.defaultTerms}` : "",
  ].filter(Boolean).join("\n\n");
  for (const model of [OUTREACH_MODEL, FALLBACK_MODEL]) {
    const res = await client.messages.parse({
      model,
      max_tokens: 8000,
      system: DOC_SYSTEM,
      output_config: { effort: "medium", format: zodOutputFormat(DocDraft) },
      messages: [{ role: "user", content: prompt }],
    });
    if (res.stop_reason === "refusal") continue;
    if (!res.parsed_output) throw new Error("Claude returned no draft. Try again.");
    return { ...res.parsed_output, model };
  }
  throw new Error("Claude declined this brief. Reword it and try again.");
}

const Cover = z.object({ subject: z.string(), body: z.string() });
/** Short covering email for sending a document to a client. */
export async function draftCoverEmail(o: { kind: string; language: "en" | "ar"; client: string; contactName?: string | null; title: string; total: string; due?: string | null; senderName: string; senderTitle?: string | null; extra?: string | null }) {
  const client = await claude();
  const res = await client.messages.parse({
    model: OUTREACH_MODEL,
    max_tokens: 2000,
    system: `You write short, warm, professional emails from Standouta's team to a client, sending them a ${o.kind}. 50 to 110 words. Plain text, no markdown. Say what the document is, the one thing that matters (total, due date or what to do next), that the link below opens it, and offer a quick call. Do not include the link itself; it is added below the email. End with the sender's first name, title on the next line, then "Standouta". Write in ${o.language === "ar" ? "Modern Standard Arabic" : "English"}.`,
    output_config: { effort: "low", format: zodOutputFormat(Cover) },
    messages: [{ role: "user", content: [`Client: ${o.client}`, o.contactName && `Recipient: ${o.contactName}`, `Document: ${o.title}`, `Total: ${o.total}`, o.due && `Due or valid until: ${o.due}`, `Sender: ${o.senderName}${o.senderTitle ? `, ${o.senderTitle}` : ""}`, o.extra && `Note from sender: ${o.extra}`].filter(Boolean).join("\n") }],
  });
  if (!res.parsed_output) throw new Error("Claude returned no email. Try again.");
  return res.parsed_output;
}

// ---------- Team tools ----------
async function structured<T extends z.ZodType>(schema: T, system: string, prompt: string, effort: "low" | "medium" = "low", maxTokens = 3000): Promise<z.infer<T>> {
  const client = await claude();
  for (const model of [OUTREACH_MODEL, FALLBACK_MODEL]) {
    const res = await client.messages.parse({ model, max_tokens: maxTokens, system, output_config: { effort, format: zodOutputFormat(schema) }, messages: [{ role: "user", content: prompt }] });
    if (res.stop_reason === "refusal") continue;
    if (!res.parsed_output) throw new Error("Claude returned nothing. Try again.");
    return res.parsed_output as z.infer<T>;
  }
  throw new Error("Claude declined this request. Reword it and try again.");
}

const TaskPlan = z.object({
  title: z.string(),
  description: z.string(),
  checklist: z.array(z.string()),
  labels: z.array(z.string()),
  estimate_hours: z.number(),
  priority: z.number(),
});
/** Turns a rough line into a clear task: a sharper title, what done looks like, steps, labels and an estimate. */
export async function planTask(o: { title: string; notes?: string | null; assignee?: string | null; context?: string | null }) {
  return structured(TaskPlan,
    `You help the manager of Standouta, a digital studio in Cairo serving Saudi and Egyptian brands, write clear tasks for the team (business development, account management, social media and media buying).
Return: a short action title (max 9 words, starts with a verb); a description of 2 to 4 sentences saying why it matters and what done looks like; 3 to 7 concrete checklist steps; 1 to 3 lowercase labels from: outreach, research, proposal, client, content, ads, design, dev, admin, follow-up; an estimate in hours (0.25 to 16); and a priority from 1 (urgent) to 4 (low).
Keep the language of the input (Arabic stays Arabic). Never invent facts, names or numbers that are not given.`,
    [`Task: ${o.title}`, o.notes && `Notes: ${o.notes}`, o.assignee && `For: ${o.assignee}`, o.context && `Context: ${o.context}`].filter(Boolean).join("\n"));
}

const ChatSummary = z.object({ summary: z.string(), decisions: z.array(z.string()), open_questions: z.array(z.string()), action_items: z.array(z.object({ who: z.string(), what: z.string() })) });
export async function summariseChat(lines: string[]) {
  return structured(ChatSummary,
    `Summarise a team chat for someone catching up. Be brief and concrete: a 2 to 3 sentence summary, then decisions made, questions still open, and action items with who owns them (use the names in the chat). Empty lists are fine. Keep the chat's language. Don't invent anything.`,
    lines.join("\n"));
}

const BriefDraft = z.object({ why_them: z.string(), what_we_know: z.string(), plan: z.string(), offer: z.string(), est_value: z.number(), currency: z.string() });
/** Nouran's brief to Amir on a high-value prospect, drafted from what the team already found. */
export async function draftBrief(o: { company: string; facts: string[]; notes: string[]; services: string[] }) {
  return structured(BriefDraft,
    `You help Standouta's sales manager brief the founder on a high-value prospect before anyone contacts them. Standouta builds websites, e-commerce, apps, AI automation, branding, social media, content and paid ads for brands in Saudi Arabia and Egypt.
Write for a busy founder, plain text, short lines:
- why_them: 2 to 3 sentences on why this prospect is worth special effort, from the facts only.
- what_we_know: bullet-style lines (each starting "- ") of the most useful facts.
- plan: numbered steps of what to prepare or do before the first contact (e.g. a mini audit, a concept, the right person to reach, timing), 3 to 6 steps.
- offer: the one offer to lead with and why, 1 to 2 sentences.
- est_value and currency: a rough first-project value only if the facts support one, otherwise 0; currency SAR for Saudi, EGP for Egypt, else USD.
Never invent facts, numbers or names.`,
    [`Company: ${o.company}`, o.facts.length ? `Facts:\n- ${o.facts.join("\n- ")}` : "", o.notes.length ? `Team notes:\n- ${o.notes.join("\n- ")}` : "", o.services.length ? `Services that might fit: ${o.services.join(", ")}` : ""].filter(Boolean).join("\n\n"), "medium");
}

const Insights = z.object({
  headline: z.string(),
  wins: z.array(z.string()),
  watch: z.array(z.string()),
  suggestions: z.array(z.object({ title: z.string(), why: z.string() })),
});
export type InsightsOut = z.infer<typeof Insights>;
/** Coaching notes from HQ's own numbers. Supportive, specific, about the work and never the person's character. */
export async function activityInsights(o: { who: string; scope: "member" | "team"; data: string }) {
  return structured(Insights,
    `You are a supportive coach for Standouta's small sales and account team. You get numbers recorded inside Standouta HQ only: time active in HQ, prospects researched, emails sent, replies, meetings, stage changes, tasks and tickets.
Write: a one-sentence headline; 1 to 3 wins; 0 to 3 things to watch (work patterns, never character or personality judgments, never health or private life); and 2 to 4 concrete suggestions for the coming week, each with a short why that cites the numbers.
Time in HQ is not the same as effort: say so if you mention it, and focus on outcomes. Be warm and direct. Write in English. Don't invent numbers.`,
    `${o.scope === "team" ? "Team" : "Person"}: ${o.who}\n\n${o.data}`, "medium");
}
