"use client";
import { useState, useTransition } from "react";
import { Star, Hand } from "lucide-react";
import { claimProspect, setStage, toggleHero, assignProspect, markDoNotContact } from "@/app/actions";
import { STAGES, INVALID_REASONS, invalidReasonLabel, type Stage, type InvalidReason } from "@/lib/types";

export function ClaimButton({ id }: { id: string }) {
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => start(() => claimProspect(id))} className="chip bg-brand/15 py-1 text-brand hover:bg-brand/25"><Hand size={12} /> Claim</button>;
}

/** The two kinds of Invalid, as big buttons. Used wherever someone marks a prospect invalid. */
export function InvalidReasonChoice({ onPick, disabled }: { onPick: (reason: InvalidReason) => void; disabled?: boolean }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {INVALID_REASONS.map((x) => (
        <button key={x.key} type="button" disabled={disabled} onClick={() => onPick(x.key)} className="rounded-2xl border border-line bg-ink p-3 text-left transition hover:border-citron/60 disabled:opacity-50">
          <div className="text-sm font-medium text-mineral">{x.label}</div>
          <div className="mt-0.5 text-xs text-zinc-500">{x.hint}</div>
        </button>
      ))}
    </div>
  );
}

export function StagePicker({ id, stage, invalidReason }: { id: string; stage: Stage; invalidReason?: string | null }) {
  const [p, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState(false); // Invalid always asks which kind
  const move = (to: Stage, reason?: string) => start(async () => { const r = await setStage(id, to, reason); setErr(r.ok ? null : r.error); });
  return (
    <div>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {STAGES.map((s) => (
          <button key={s.key} disabled={p} title={s.hint} onClick={() => {
            if (s.key === "invalid") return setAsking((x) => !x);
            setAsking(false);
            move(s.key, s.key === "lost" ? prompt("Why was it lost? (optional)") ?? undefined : undefined);
          }}
            className={`chip shrink-0 py-1.5 transition ${stage === s.key ? s.tone + " ring-1 ring-white/20" : "bg-raised text-zinc-500 hover:text-zinc-200"}`}>{s.label}</button>
        ))}
      </div>
      {asking && (
        <div className="mt-2 rounded-2xl border border-line bg-raised p-3">
          <div className="mb-2 text-sm text-zinc-300">Why is it invalid?</div>
          <InvalidReasonChoice disabled={p} onPick={(reason) => { setAsking(false); move("invalid", reason); }} />
        </div>
      )}
      {!asking && stage === "invalid" && <p className="mt-1 text-xs text-zinc-500">Marked invalid{invalidReasonLabel(invalidReason) ? `: ${invalidReasonLabel(invalidReason)!.toLowerCase()}` : ""}. Tap Invalid again to change why, or another stage to bring it back.</p>}
      {stage === "no_need" && <p className="mt-1 text-xs text-zinc-500">Doing well already and doesn&apos;t need our services. Tap another stage to bring it back.</p>}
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
