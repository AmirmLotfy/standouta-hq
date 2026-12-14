"use client";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { CHECKS, SERVICES } from "@/lib/types";
import { saveResearch } from "@/app/actions";
import { useOutreach } from "@/components/outreach-context";

/** Step 1. What the researcher found and what to offer. Saved on its own, or automatically when the email is written. */
export function ResearchForm({ id }: { id: string }) {
  const { research, setResearch, dirty, markSaved, language } = useOutreach();
  const { checks, offers, notes } = research;
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const suggested = Array.from(new Set(CHECKS.filter((c) => checks[c.key]).flatMap((c) => c.services)));
  const found = CHECKS.filter((c) => checks[c.key]).length;
  const toggleCheck = (k: string) => setResearch((r) => {
    const on = !r.checks[k];
    const add = on ? CHECKS.find((c) => c.key === k)!.services : [];
    return { ...r, checks: { ...r.checks, [k]: on }, offers: Array.from(new Set([...r.offers, ...add])) };
  });
  const save = () => start(async () => {
    setErr(null);
    const r = await saveResearch(id, research, language);
    if (!r.ok) return setErr(r.error);
    markSaved(); setSaved(true); setTimeout(() => setSaved(false), 2000);
  });
  return (
    <div className="space-y-4">
      <div>
        <div className="label">What did you find on their site and socials?{found > 0 && <span className="ml-1 normal-case tracking-normal text-zinc-500">· {found} found</span>}</div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CHECKS.map((c) => (
            <label key={c.key} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${checks[c.key] ? "border-brand/60 bg-brand/10" : "border-line hover:bg-white/[.03]"}`}>
              <input type="checkbox" checked={!!checks[c.key]} onChange={() => toggleCheck(c.key)} className="accent-brand" />{c.label}
            </label>
          ))}
        </div>
      </div>
      <div>
        <div className="label">What should we offer them?</div>
        <div className="flex flex-wrap gap-1.5">
          {SERVICES.map((s) => {
            const on = offers.includes(s);
            return (
              <button key={s} type="button" aria-pressed={on} onClick={() => setResearch((r) => ({ ...r, offers: on ? r.offers.filter((x) => x !== s) : [...r.offers, s] }))}
                className={`chip py-1.5 ${on ? "bg-citron text-[#20211f]" : suggested.includes(s) ? "bg-brand/10 text-brand" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>
                {on && <Check size={12} />}{s}
              </button>
            );
          })}
        </div>
        {suggested.some((s) => !offers.includes(s)) && <p className="mt-1.5 text-xs text-zinc-500">Tinted ones match what you found.</p>}
      </div>
      <div>
        <label className="label" htmlFor={`notes-${id}`}>Notes for the email</label>
        <textarea id={`notes-${id}`} value={notes} onChange={(e) => setResearch((r) => ({ ...r, notes: e.target.value }))} rows={3} dir="auto" className="input"
          placeholder="e.g. Their menu is a PDF, Instagram has 40k followers but no link to order, opening a new branch in Jeddah" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} className="btn-soft" disabled={p}>{p ? <Loader2 size={15} className="animate-spin" /> : saved ? <Check size={15} /> : null} {saved ? "Saved" : "Save research"}</button>
        <span className="text-xs text-zinc-500">{dirty ? "Not saved yet. Writing the email below saves it too." : "The email below is written from this."}</span>
      </div>
      {err && <p className="text-sm text-coral">{err}</p>}
    </div>
  );
}
