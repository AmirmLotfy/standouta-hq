"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Wand2, Loader2, Check, PauseCircle, MessageSquareReply, ArrowRight, Send, Save, Search, Trash2, Pencil } from "lucide-react";
import { Avatar, Empty } from "@/components/ui";
import { saveBrief, replyBrief, deleteBrief, aiDraftBrief, findProspects, type BriefInput } from "@/app/team-actions";

export type Brief = {
  id: string; prospect_id: string; company: string; city: string | null; industry: string | null; stage: string; website: string | null;
  author_id: string | null; author: string | null; author_color: string | null; author_v: string | null;
  why_them: string; what_we_know: string | null; plan: string; offer: string | null; est_value: number | null; currency: string;
  status: "draft" | "sent" | "approved" | "changes" | "parked"; reply: string | null; replier: string | null; replied_at: string | null; created_at: string; updated_at: string;
};
const STATUS: Record<Brief["status"], { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-raised text-zinc-400" }, sent: { label: "Waiting for Amir", cls: "bg-citron/15 text-citron" },
  approved: { label: "Approved", cls: "bg-emerald-400/15 text-emerald-300" }, changes: { label: "Changes asked", cls: "bg-coral/15 text-coral" }, parked: { label: "Parked", cls: "bg-raised text-zinc-500" },
};
const money = (n: number | null, c: string) => (n ? `${Math.round(Number(n)).toLocaleString("en-US")} ${c}` : null);
const when = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" });

export function BriefsApp({ briefs, me, openId, fresh }: { briefs: Brief[]; me: { id: string; owner: boolean }; openId: string | null; fresh: { id: string; company: string } | null }) {
  const [sel, setSel] = useState<string | "new" | null>(fresh ? "new" : openId ?? briefs[0]?.id ?? null);
  const [editing, setEditing] = useState<Brief | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");
  const shown = briefs.filter((b) => filter === "all" || ["sent", "changes", "draft"].includes(b.status));
  const cur = typeof sel === "string" && sel !== "new" ? briefs.find((b) => b.id === sel) ?? null : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className={`${sel ? "hidden lg:block" : ""}`}>
        <div className="mb-3 flex items-center gap-2">
          {(["open", "all"] as const).map((f) => <button key={f} onClick={() => setFilter(f)} className={`chip py-1.5 ${filter === f ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{f === "open" ? "Open" : "All"}</button>)}
          <button onClick={() => { setEditing(null); setSel("new"); }} className="btn-primary ml-auto py-1.5 text-sm"><Plus size={15} /> New brief</button>
        </div>
        {shown.length === 0 ? <div className="card"><Empty>No briefs here yet.</Empty></div> : (
          <div className="card divide-y divide-line overflow-hidden">
            {shown.map((b) => (
              <button key={b.id} onClick={() => { setEditing(null); setSel(b.id); }} className={`block w-full px-4 py-3 text-left hover:bg-white/[.025] ${sel === b.id ? "bg-white/[.04]" : ""}`}>
                <div className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-medium">{b.company}</span><span className={`chip shrink-0 py-0 text-[10px] ${STATUS[b.status].cls}`}>{STATUS[b.status].label}</span></div>
                <div className="mt-0.5 line-clamp-2 text-xs text-zinc-500" dir="auto">{b.why_them}</div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-600">{b.author && <Avatar name={b.author} color={b.author_color} id={b.author_id} v={b.author_v} size={14} />}{b.author?.split(" ")[0]} · {when(b.updated_at)}{money(b.est_value, b.currency) && ` · ${money(b.est_value, b.currency)}`}</div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className={`${sel ? "" : "hidden lg:block"}`}>
        {sel === "new" || editing ? <BriefForm key={editing?.id ?? "new"} brief={editing} fresh={editing ? null : fresh} onDone={(id) => { setEditing(null); setSel(id); }} onCancel={() => { setEditing(null); setSel(cur?.id ?? briefs[0]?.id ?? null); }} />
          : cur ? <BriefView b={cur} me={me} onEdit={() => setEditing(cur)} onBack={() => setSel(null)} />
          : <div className="card grid min-h-[300px] place-items-center p-8 text-center text-sm text-zinc-500">Pick a brief, or write a new one from a prospect worth special effort.</div>}
      </div>
    </div>
  );
}

function BriefView({ b, me, onEdit, onBack }: { b: Brief; me: { id: string; owner: boolean }; onEdit: () => void; onBack: () => void }) {
  const router = useRouter();
  const [reply, setReply] = useState("");
  const [makeTask, setMakeTask] = useState(true);
  const [busy, start] = useTransition();
  const answer = (s: "approved" | "changes" | "parked") => start(async () => { try { await replyBrief(b.id, s, reply || null, s === "approved" && makeTask); setReply(""); router.refresh(); } catch (e) { alert(e instanceof Error ? e.message : "Couldn't save"); } });
  const mine = b.author_id === me.id || me.owner;
  return (
    <article className="card p-5">
      <button onClick={onBack} className="mb-3 text-xs text-zinc-500 hover:text-zinc-200 lg:hidden">Back to briefs</button>
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/prospects/${b.prospect_id}`} className="inline-flex items-center gap-1.5 text-xl font-semibold hover:text-citron">{b.company}<ArrowRight size={16} /></Link>
          <div className="text-xs text-zinc-500">{[b.industry, b.city, b.stage].filter(Boolean).join(" · ")}</div>
        </div>
        <span className={`chip py-1 ${STATUS[b.status].cls}`}>{STATUS[b.status].label}</span>
      </div>
      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        {money(b.est_value, b.currency) && <div><div className="label">First project, roughly</div><div className="mt-0.5 text-lg font-semibold text-citron">{money(b.est_value, b.currency)}</div></div>}
        <div><div className="label">From</div><div className="mt-0.5 flex items-center gap-1.5">{b.author && <Avatar name={b.author} color={b.author_color} id={b.author_id} v={b.author_v} size={20} />}{b.author} · {when(b.created_at)}</div></div>
      </div>
      <Block title="Why them" text={b.why_them} />
      {b.what_we_know && <Block title="What we know" text={b.what_we_know} />}
      <Block title="What to do before contacting them" text={b.plan} />
      {b.offer && <Block title="Lead with" text={b.offer} />}
      {b.reply && <div className="mt-4 rounded-2xl border border-line bg-white/[.02] p-3"><div className="label mb-1">{b.replier ?? "Amir"} replied · {b.replied_at && when(b.replied_at)}</div><p className="whitespace-pre-line text-sm" dir="auto">{b.reply}</p></div>}
      {me.owner && b.status !== "draft" && (
        <div className="mt-5 border-t border-line pt-4">
          <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={2} placeholder="Your answer to Nouran (optional for approve)" className="input mb-2 text-sm" dir="auto" />
          <label className="mb-3 flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={makeTask} onChange={(e) => setMakeTask(e.target.checked)} className="accent-citron" /> When I approve, give {b.author?.split(" ")[0] ?? "the author"} a task with these steps</label>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} onClick={() => answer("approved")} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Approve</button>
            <button disabled={busy || !reply.trim()} onClick={() => answer("changes")} className="btn-soft" title="Write what to change first"><MessageSquareReply size={15} /> Ask for changes</button>
            <button disabled={busy} onClick={() => answer("parked")} className="btn-ghost"><PauseCircle size={15} /> Park it</button>
          </div>
        </div>
      )}
      {mine && ["draft", "changes", "parked"].includes(b.status) && (
        <div className="mt-5 flex gap-2 border-t border-line pt-4">
          <button onClick={onEdit} className="btn-soft"><Pencil size={15} /> {b.status === "changes" ? "Revise and resend" : "Edit"}</button>
          <button onClick={() => confirm("Delete this brief?") && start(async () => { await deleteBrief(b.id); router.refresh(); onBack(); })} className="btn-ghost text-coral"><Trash2 size={15} /> Delete</button>
        </div>
      )}
    </article>
  );
}
const Block = ({ title, text }: { title: string; text: string }) => <div className="mb-4"><div className="label mb-1">{title}</div><p className="whitespace-pre-line text-sm leading-6 text-zinc-200" dir="auto">{text}</p></div>;

function BriefForm({ brief, fresh, onDone, onCancel }: { brief: Brief | null; fresh: { id: string; company: string } | null; onDone: (id: string) => void; onCancel: () => void }) {
  const router = useRouter();
  const [p, setP] = useState<{ id: string; company: string } | null>(brief ? { id: brief.prospect_id, company: brief.company } : fresh);
  const [f, setF] = useState<Omit<BriefInput, "prospect_id">>(brief ? { why_them: brief.why_them, what_we_know: brief.what_we_know, plan: brief.plan, offer: brief.offer, est_value: brief.est_value, currency: brief.currency } : { why_them: "", what_we_know: "", plan: "", offer: "", est_value: null, currency: "SAR" });
  const [term, setTerm] = useState("");
  const [hits, setHits] = useState<{ id: string; company: string; city: string | null; stage: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [busy, start] = useTransition();
  useEffect(() => { if (term.trim().length < 2) { setHits([]); return; } const h = setTimeout(() => findProspects(term).then(setHits), 250); return () => clearTimeout(h); }, [term]);
  const draft = async () => {
    if (!p) return;
    setDrafting(true); setMsg(null);
    const r = await aiDraftBrief(p.id);
    setDrafting(false);
    if ("error" in r) return setMsg(r.error ?? null);
    const d = r.draft!;
    setF({ why_them: d.why_them, what_we_know: d.what_we_know, plan: d.plan, offer: d.offer, est_value: d.est_value || null, currency: d.currency || f.currency });
    setMsg("Claude drafted this from the research and notes. Make it yours before sending.");
  };
  const save = (send: boolean) => start(async () => {
    if (!p) return setMsg("Pick a prospect first.");
    try { const id = await saveBrief({ ...f, prospect_id: p.id, send }, brief?.id); router.refresh(); onDone(id); } catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't save"); }
  });
  return (
    <div className="card space-y-3 p-5">
      <h2 className="text-lg font-semibold">{brief ? "Revise brief" : "New brief for Amir"}</h2>
      {p ? (
        <div className="flex items-center gap-2"><span className="chip bg-raised py-1.5 text-sm">{p.company}</span>{!brief && <button onClick={() => setP(null)} className="text-xs text-zinc-500 hover:text-zinc-200">Change</button>}
          <button onClick={draft} disabled={drafting} className="btn-soft ml-auto py-1.5 text-sm">{drafting ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />} Draft with Claude</button></div>
      ) : (
        <div className="relative"><Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" /><input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Which prospect?" className="input pl-9" />
          {hits.length > 0 && <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-raised shadow-xl">{hits.map((h) => <button key={h.id} onClick={() => { setP(h); setTerm(""); }} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-white/5">{h.company}<span className="text-[11px] text-zinc-500">{[h.city, h.stage].filter(Boolean).join(" · ")}</span></button>)}</div>}
        </div>
      )}
      <Area label="Why them" hint="Why this prospect deserves special effort" value={f.why_them} onChange={(v) => setF({ ...f, why_them: v })} rows={3} />
      <Area label="What we know" hint="Facts from research: size, channels, gaps, people" value={f.what_we_know ?? ""} onChange={(v) => setF({ ...f, what_we_know: v })} rows={4} />
      <Area label="What to do before contacting them" hint="One step per line: an audit, a concept, the right person, timing" value={f.plan} onChange={(v) => setF({ ...f, plan: v })} rows={5} />
      <Area label="Lead with" hint="The one offer to open with, and why" value={f.offer ?? ""} onChange={(v) => setF({ ...f, offer: v })} rows={2} />
      <div className="flex gap-2">
        <label className="block flex-1"><span className="label mb-1 block">First project, roughly</span><input type="number" min={0} value={f.est_value ?? ""} onChange={(e) => setF({ ...f, est_value: e.target.value ? Number(e.target.value) : null })} className="input" /></label>
        <label className="block w-28"><span className="label mb-1 block">Currency</span><select value={f.currency ?? "SAR"} onChange={(e) => setF({ ...f, currency: e.target.value })} className="input">{["SAR", "EGP", "USD", "AED"].map((c) => <option key={c}>{c}</option>)}</select></label>
      </div>
      {msg && <p className="text-sm text-zinc-400">{msg}</p>}
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <button onClick={onCancel} className="btn-ghost">Cancel</button>
        <button onClick={() => save(false)} disabled={busy} className="btn-soft"><Save size={15} /> Save draft</button>
        <button onClick={() => save(true)} disabled={busy || !p || !f.why_them.trim() || !f.plan.trim()} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send to Amir</button>
      </div>
    </div>
  );
}
const Area = ({ label, hint, value, onChange, rows }: { label: string; hint: string; value: string; onChange: (v: string) => void; rows: number }) => (
  <label className="block"><span className="label mb-1 block">{label}</span><textarea value={value} onChange={(e) => onChange(e.target.value)} rows={rows} placeholder={hint} className="input text-sm" dir="auto" /></label>
);
