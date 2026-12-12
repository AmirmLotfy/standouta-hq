"use client";
import { useState, useTransition } from "react";
import { Star, Hand } from "lucide-react";
import { claimProspect, setStage, toggleHero, assignProspect, markDoNotContact } from "@/app/actions";
import { STAGES, type Stage } from "@/lib/types";

export function ClaimButton({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => start(() => claimProspect(id))} className="chip bg-brand/15 py-1 text-brand hover:bg-brand/25"><Hand size={12} /> Claim</button>;
}

export function StagePicker({ id, stage }: { id: string; stage: Stage }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STAGES.map((s) => (
          <button key={s.key} disabled={p} onClick={() => {
            const reason = s.key === "lost" ? prompt("Why was it lost? (optional)") ?? undefined : undefined;
            start(async () => { const r = await setStage(id, s.key, reason); setErr(r.ok ? null : r.error); });
          }}
            className={`chip shrink-0 py-1.5 transition ${stage === s.key ? s.tone + " ring-1 ring-white/20" : "bg-raised text-zinc-500 hover:text-zinc-200"}`}>{s.label}</button>
        ))}
      </div>
      {err && <p className="mt-1 text-xs text-rose-300">{err}</p>}
    </div>
  );
}

export function HeroToggle({ id, on, idea }: { id: string; on: boolean; idea: string | null }) {
  const [p, start] = useTransition();
  return (
    <button disabled={p} onClick={() => {
      const next = !on;
      const text = next ? prompt("What would we build for them? (a new website, an AI assistant, an app...)", idea ?? "") ?? "" : undefined;
      start(() => toggleHero(id, next, text));
    }} className={`btn ${on ? "bg-amber-300/15 text-amber-200" : "btn-ghost"}`}>
      <Star size={15} className={on ? "fill-amber-300 text-amber-300" : ""} /> {on ? "Hero pick" : "Make hero pick"}
    </button>
  );
}

export function OwnerSelect({ id, owner, team }: { id: string; owner: string | null; team: { user_id: string; full_name: string }[] }) {
  const [p, start] = useTransition();
  return (
    <select disabled={p} defaultValue={owner ?? ""} onChange={(e) => start(() => assignProspect(id, e.target.value || null))} className="input w-auto py-1.5 text-xs">
      <option value="">Unclaimed</option>
      {team.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}
    </select>
  );
}

export function DoNotContact({ id, value }: { id: string; value: string | null }) {
  const [p, start] = useTransition();
  return (
    <select disabled={p} defaultValue={value ?? ""} onChange={(e) => start(() => markDoNotContact(id, e.target.value))} className="input w-auto py-1.5 text-xs">
      <option value="">OK to contact</option>
      <option value="opted-out">Asked not to be contacted</option>
      <option value="bounced">Email bounced</option>
      <option value="do-not-contact">Do not contact</option>
    </select>
  );
}
