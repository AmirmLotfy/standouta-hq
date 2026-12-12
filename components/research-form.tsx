"use client";
import { useState, useTransition } from "react";
import { CHECKS, SERVICES } from "@/lib/types";
import { saveResearch } from "@/app/actions";

export function ResearchForm({ id, initial }: { id: string; initial: { checks: Record<string, boolean>; notes: string | null; opportunities: string[]; language: string } }) {
  const [checks, setChecks] = useState<Record<string, boolean>>(initial.checks ?? {});
  const [offers, setOffers] = useState<string[]>(initial.opportunities ?? []);
  const [saved, setSaved] = useState(false);
  const [p, start] = useTransition();
  const suggested = Array.from(new Set(CHECKS.filter((c) => checks[c.key]).flatMap((c) => c.services)));
  const toggleCheck = (k: string) => {
    const next = { ...checks, [k]: !checks[k] };
    setChecks(next);
    const add = CHECKS.find((c) => c.key === k)!.services;
    if (next[k]) setOffers((o) => Array.from(new Set([...o, ...add])));
  };
  return (
    <form action={(f) => start(async () => { await saveResearch(id, f); setSaved(true); setTimeout(() => setSaved(false), 2000); })} className="space-y-4">
      <div>
        <div className="label">What did you find on their site and socials?</div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {CHECKS.map((c) => (
            <label key={c.key} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${checks[c.key] ? "border-brand/60 bg-brand/10" : "border-line hover:bg-white/[.03]"}`}>
              <input type="checkbox" name={`check_${c.key}`} checked={!!checks[c.key]} onChange={() => toggleCheck(c.key)} className="accent-brand" />{c.label}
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
              <label key={s} className={`chip cursor-pointer py-1.5 ${on ? "bg-citron text-[#20211f]" : suggested.includes(s) ? "bg-brand/10 text-brand" : "border border-zinc-700 text-zinc-400"}`}>
                <input type="checkbox" name="offer" value={s} checked={on} onChange={() => setOffers((o) => on ? o.filter((x) => x !== s) : [...o, s])} className="hidden" />{s}
              </label>
            );
          })}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-3"><label className="label">Notes for the email</label><textarea name="notes" defaultValue={initial.notes ?? ""} rows={3} className="input" placeholder="e.g. Their menu is a PDF, Instagram has 40k followers but no link to order, opening a new branch in Jeddah" /></div>
        <div><label className="label">Email language</label><select name="language" defaultValue={initial.language} className="input"><option value="en">English</option><option value="ar">Arabic</option></select></div>
      </div>
      <button className="btn-primary" disabled={p}>{p ? "Saving..." : saved ? "Saved" : "Save research"}</button>
    </form>
  );
}
