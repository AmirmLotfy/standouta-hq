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
