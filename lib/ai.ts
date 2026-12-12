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
  senderName: string;
  senderTitle?: string | null;
  previousEmail?: { subject: string; body: string } | null;
  tone?: "warm" | "direct" | "bold";
  extra?: string | null;   // "make it shorter", "mention Ramadan" ...
};

const SYSTEM = `You write cold outreach emails for Standouta (standouta.com), a digital studio from Cairo that serves brands in Saudi Arabia and Egypt: websites, e-commerce, mobile apps, AI automation, SaaS, branding, social media design, content, marketing strategy and media buying.

Write like a sharp senior strategist who actually looked at the prospect's business, never like a template.
- Open with one specific observation about their business taken from the findings. No flattery, no "I hope this finds you well".
- Tie that observation to one clear business outcome (more bookings, more online orders, stronger brand recall), then name only the offers given.
- One low-effort ask: a 15-minute call or permission to send a short concept. No attachments promised unless the notes say so.
- 70 to 130 words for a first email, 40 to 80 for a follow-up. Short paragraphs. Plain text, no markdown, no emojis.
- Subject: under 7 words, specific to them, no clickbait.
- Arabic emails: Modern Standard Arabic with a natural Gulf-friendly business tone when the prospect is in Saudi Arabia, Egyptian-friendly MSA for Egypt. Right-to-left text only, no transliteration.
- Never invent facts, numbers, clients or results that are not in the brief.
- End with the sender's first name and title on separate lines, then "Standouta".
- A follow-up must add one new angle or a tiny idea, refer back briefly, and stay polite. Never guilt-trip.`;

function render(b: EmailBrief) {
  return [
    `Write a ${b.kind === "first" ? "first cold email" : `follow-up #${b.step ?? 1}`} in ${b.language === "ar" ? "Arabic" : "English"}.`,
    `Company: ${b.company}${b.website ? ` (${b.website})` : ""}`,
    b.industry && `Industry: ${b.industry}`,
    b.city && `Location: ${b.city}`,
    b.contactName && `Recipient: ${b.contactName}${b.contactTitle ? `, ${b.contactTitle}` : ""}`,
    `What we found: ${b.findings.length ? b.findings.join("; ") : "nothing specific yet"}`,
    b.notes && `Researcher notes: ${b.notes}`,
    `Offer: ${b.offers.join(", ") || "a website and digital presence review"}`,
    `Sender: ${b.senderName}${b.senderTitle ? `, ${b.senderTitle}` : ""}`,
    `Tone: ${b.tone ?? "warm"}`,
    b.previousEmail && `Previous email we sent:\nSubject: ${b.previousEmail.subject}\n${b.previousEmail.body}`,
    b.extra && `Extra instruction from the sender: ${b.extra}`,
  ].filter(Boolean).join("\n");
}

export async function generateEmail(brief: EmailBrief): Promise<GeneratedEmail> {
  const client = await claude();
  for (const model of [OUTREACH_MODEL, FALLBACK_MODEL]) {
    const res = await client.messages.parse({
      model,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: "low", format: zodOutputFormat(Email) },
      messages: [{ role: "user", content: render(brief) }],
    });
    if (res.stop_reason === "refusal") continue; // retry once on the previous Sonnet
    if (!res.parsed_output) throw new Error("The writer returned no email. Try again.");
    return { ...res.parsed_output, model };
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
