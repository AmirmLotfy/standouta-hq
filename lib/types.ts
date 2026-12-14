export type Role = "owner" | "manager" | "member";
export type Stage = "new" | "researched" | "contacted" | "follow_up" | "replied" | "meeting" | "proposal" | "won" | "lost" | "no_reply" | "invalid" | "no_need";

export const STAGES: { key: Stage; label: string; tone: string; hint?: string }[] = [
  { key: "new", label: "New", tone: "border border-zinc-600 text-zinc-300" },
  { key: "researched", label: "Researched", tone: "border border-blue/50 text-blue" },
  { key: "contacted", label: "Contacted", tone: "bg-blue/15 text-blue" },
  { key: "follow_up", label: "Following up", tone: "bg-blue/30 text-[#d6e7f6]" },
  { key: "replied", label: "Replied", tone: "border border-citron/60 text-citron" },
  { key: "meeting", label: "Meeting", tone: "bg-coral/15 text-coral" },
  { key: "proposal", label: "Proposal", tone: "bg-coral text-[#20211f]" },
  { key: "won", label: "Won", tone: "bg-citron text-[#20211f]" },
  { key: "lost", label: "Lost", tone: "border border-coral/40 text-coral/80" },
  { key: "no_reply", label: "No reply", tone: "bg-zinc-700/40 text-zinc-400" },
  { key: "invalid", label: "Invalid", tone: "border border-dashed border-zinc-600 text-zinc-500", hint: "The details we hold are wrong, or the company no longer exists" },
  { key: "no_need", label: "No need", tone: "bg-mineral/10 text-zinc-300", hint: "Doing well already and doesn't need our services" },
];
export const stageOf = (s: Stage) => STAGES.find((x) => x.key === s) ?? STAGES[0];

/** Stages for companies that were never real prospects, so they stay out of the funnel count and out of anyone's open load. */
export const OUT_OF_FUNNEL: Stage[] = ["invalid", "no_need"];

/** Why a prospect is marked Invalid. The team picks one when they set the stage. */
export type InvalidReason = "wrong_data" | "closed";
export const INVALID_REASONS: { key: InvalidReason; label: string; hint: string }[] = [
  { key: "wrong_data", label: "Wrong details", hint: "The website, email or phone we hold isn't theirs or doesn't work." },
  { key: "closed", label: "No longer exists", hint: "The company has closed or can't be found any more." },
];
export const invalidReasonLabel = (r: string | null | undefined) => INVALID_REASONS.find((x) => x.key === r)?.label ?? null;

/** Standouta's service menu, used in research and email generation. */
export const SERVICES = [
  "Website design & development",
  "E-commerce store",
  "Mobile app",
  "AI solution / automation",
  "SaaS / custom software",
  "Branding & identity",
  "Social media design",
  "Content writing",
  "Marketing strategy",
  "Media buying",
  "SEO",
] as const;

/** What a researcher checks on a prospect's site and socials. Each finding maps to services. */
export const CHECKS: { key: string; label: string; services: string[] }[] = [
  { key: "no_site", label: "No website or a dead link", services: ["Website design & development"] },
  { key: "dated_site", label: "Website looks dated", services: ["Website design & development", "Branding & identity"] },
  { key: "not_mobile", label: "Breaks or crawls on mobile", services: ["Website design & development"] },
  { key: "no_arabic", label: "No Arabic version", services: ["Website design & development", "Content writing"] },
  { key: "no_english", label: "No English version", services: ["Website design & development", "Content writing"] },
  { key: "no_shop", label: "Sells offline only, no online store", services: ["E-commerce store"] },
  { key: "no_app", label: "Repeat customers but no app", services: ["Mobile app"] },
  { key: "manual_ops", label: "Manual bookings, WhatsApp orders or forms", services: ["AI solution / automation", "SaaS / custom software"] },
  { key: "weak_brand", label: "Inconsistent logo or visual identity", services: ["Branding & identity"] },
  { key: "weak_social", label: "Low-quality or irregular social posts", services: ["Social media design", "Content writing"] },
  { key: "no_ads", label: "No visible paid ads", services: ["Media buying", "Marketing strategy"] },
  { key: "poor_seo", label: "Hard to find on Google", services: ["SEO", "Content writing"] },
];
