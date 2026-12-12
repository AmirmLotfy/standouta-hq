"use client";
import { useState } from "react";
import { Loader2, Lightbulb, RefreshCw } from "lucide-react";
import { aiActivityInsights } from "@/app/team-actions";
import type { InsightsOut } from "@/lib/ai";

export function InsightsCard({ target, initial, title }: { target: string; initial: { content: InsightsOut; created_at: string } | null; title: string }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setBusy(true); setErr(null);
    const r = await aiActivityInsights(target);
    setBusy(false);
    if ("error" in r && r.error) return setErr(r.error);
    if (r.content) setData({ content: r.content, created_at: new Date().toISOString() });
  };
  const c = data?.content;
  return (
    <section className="card p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Lightbulb size={16} className="text-citron" />{title}</h2>
        <button onClick={run} disabled={busy} className="btn-soft py-1.5 text-xs">{busy ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} {c ? "Refresh" : "Get suggestions"}</button>
      </div>
      {err && <p className="text-sm text-coral">{err}</p>}
      {!c ? <p className="text-sm text-zinc-500">Claude reads the numbers on this page and suggests what to focus on next. Nothing outside HQ is used.</p> : (
        <div className="space-y-3 text-sm">
          <p className="text-base text-zinc-100">{c.headline}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {c.wins.length > 0 && <div><div className="label mb-1">Going well</div><ul className="space-y-1 text-zinc-300">{c.wins.map((w, i) => <li key={i} className="flex gap-2"><span className="dot mt-2 text-emerald-400" />{w}</li>)}</ul></div>}
            {c.watch.length > 0 && <div><div className="label mb-1">Worth a look</div><ul className="space-y-1 text-zinc-300">{c.watch.map((w, i) => <li key={i} className="flex gap-2"><span className="dot mt-2 text-coral" />{w}</li>)}</ul></div>}
          </div>
          <div><div className="label mb-1">This week</div><ol className="space-y-2">{c.suggestions.map((s, i) => <li key={i} className="rounded-xl border border-line p-2.5"><div className="font-medium text-zinc-100">{i + 1}. {s.title}</div><div className="text-xs text-zinc-400">{s.why}</div></li>)}</ol></div>
          <p className="text-[11px] text-zinc-600">Written {new Date(data!.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" })}</p>
        </div>
      )}
    </section>
  );
}
