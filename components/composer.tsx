"use client";
import { useState, useTransition } from "react";
import { Sparkles, RefreshCw, Send } from "lucide-react";
import { draftEmail, sendFirstEmail } from "@/app/actions";
import { isArabic } from "@/lib/format";

type Saved = { lang: string; subject: string; body: string };
export function Composer({ id, defaultTo, blocked, followUpDays, saved = [] }: { id: string; defaultTo: string; blocked: string | null; followUpDays: number[]; saved?: Saved[] }) {
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [model, setModel] = useState<string | undefined>();
  const [extra, setExtra] = useState("");
  const [auto, setAuto] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [p, start] = useTransition();
  const rtl = isArabic(body);

  const gen = () => start(async () => {
    setMsg(null);
    const r = await draftEmail(id, extra || undefined);
    if (!r.ok) return setMsg(r.error);
    setSubject(r.data.subject); setBody(r.data.body); setModel(r.data.model); setExtra("");
  });
  const send = () => {
    if (!to.trim() || !subject.trim() || !body.trim()) return setMsg("Add a recipient, a subject and a message first.");
    if (!confirm(`Send this email to ${to}${cc ? ` (cc ${cc})` : ""} now?${auto ? ` Follow-ups go out after ${followUpDays.join(", ")} days if they don't reply.` : ""}`)) return;
    start(async () => {
      const r = await sendFirstEmail(id, { to, cc: cc || undefined, subject, body, model, autoFollowUp: auto });
      if (!r.ok) return setMsg(r.error);
      setSent(true); setMsg(null);
    });
  };

  if (blocked) return <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">This company is marked "{blocked}", so outreach is switched off.</p>;
  if (sent) return <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">Sent to {to}. {auto ? "Follow-ups are queued below; edit or cancel any of them." : ""}</p>;

  return (
    <div className="space-y-3">
      {saved.length > 0 && !body && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2.5 text-sm">
          <span className="text-zinc-400">Drafts written earlier for this company:</span>
          {saved.map((d) => (
            <button key={d.lang} type="button" className="btn-ghost py-1" onClick={() => { setSubject(d.subject); setBody(d.body); setModel("earlier-app"); setMsg("This draft was written earlier and signed by Nouran. Check the facts and the signature before sending."); }}>
              <span className="dot text-citron" /> {d.lang === "ar" ? "Arabic" : "English"}
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label">To</label><input value={to} onChange={(e) => setTo(e.target.value)} className="input" placeholder="name@company.com" /></div>
        <div><label className="label">Cc</label><input value={cc} onChange={(e) => setCc(e.target.value)} className="input" placeholder="optional" /></div>
      </div>
      {!body ? (
        <div className="space-y-2">
          <button onClick={gen} disabled={p} className="btn-primary w-full py-3"><Sparkles size={16} /> {p ? "Writing..." : "Write the email from my research"}</button>
          <button onClick={() => { setSubject(" "); setBody(" "); }} className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300">or write it myself</button>
        </div>
      ) : (
        <>
          <div><label className="label">Subject</label><input value={subject} onChange={(e) => setSubject(e.target.value)} dir={isArabic(subject) ? "rtl" : "ltr"} className="input" /></div>
          <div><label className="label">Message</label><textarea value={body} onChange={(e) => setBody(e.target.value)} dir={rtl ? "rtl" : "ltr"} rows={12} className="input leading-relaxed" /></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={extra} onChange={(e) => setExtra(e.target.value)} className="input" placeholder="Want changes? e.g. shorter, mention Ramadan, more formal" />
            <button onClick={gen} disabled={p} className="btn-ghost shrink-0"><RefreshCw size={15} className={p ? "animate-spin" : ""} /> Rewrite</button>
          </div>
          <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-brand" /> Follow up automatically after {followUpDays.join(", ")} days if there's no reply</label>
          <button onClick={send} disabled={p} className="btn-primary w-full py-3"><Send size={16} /> {p ? "Sending..." : "Send from my email"}</button>
        </>
      )}
      {msg && <p className="text-sm text-amber-300">{msg}</p>}
    </div>
  );
}
