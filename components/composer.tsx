"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2, PenLine, RefreshCw, Send, Languages } from "lucide-react";
import { draftEmail, sendFirstEmail } from "@/app/actions";
import { langOf } from "@/lib/format";
import { useOutreach, Pills, LANGS, TONES, type Lang, type Tone } from "@/components/outreach-context";

type Saved = { lang: string; subject: string; body: string };
type Next = { id: string; company: string; left: number } | null;
const NAME: Record<Lang, string> = { ar: "Arabic", en: "English" };

/** Step 2. Pick the language and tone, have Claude write from the research on screen, edit, send. */
export function Composer({ id, defaultTo, blocked, followUpDays, saved = [], tone: initialTone, autoFollowUp, next }: {
  id: string; defaultTo: string; blocked: string | null; followUpDays: number[]; saved?: Saved[]; tone: Tone; autoFollowUp: boolean; next: Next;
}) {
  const { research, dirty, markSaved, language, setLanguage } = useOutreach();
  const [tone, setTone] = useState<Tone>(initialTone);
  const [to, setTo] = useState(defaultTo);
  const [cc, setCc] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [model, setModel] = useState<string | undefined>();
  const [extra, setExtra] = useState("");
  const [auto, setAuto] = useState(autoFollowUp);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState<{ to: string; language: Lang; followUps: number } | null>(null);
  const [p, start] = useTransition();
  const [busy, setBusy] = useState<"write" | "send" | null>(null);
  const writing = !!body;
  const bodyLang = writing ? langOf(`${subject}\n${body}`) : language;
  const earlier = saved.find((d) => d.lang === language);

  const gen = () => start(async () => {
    setMsg(null); setBusy("write");
    const r = await draftEmail(id, { language, tone, extra: extra || undefined, research: dirty ? research : undefined });
    setBusy(null);
    if (!r.ok) return setMsg(r.error);
    markSaved();
    setSubject(r.data.subject); setBody(r.data.body); setModel(r.data.model); setExtra("");
  });
  const takeEarlier = (d: Saved) => { setSubject(d.subject); setBody(d.body); setModel("earlier-app"); setMsg("This draft was written earlier and signed by Nouran. Check the facts and the signature before sending."); };
  const send = () => {
    if (!to.trim() || !subject.trim() || !body.trim()) return setMsg("Add a recipient, a subject and a message first.");
    const fu = auto ? ` Follow-ups in ${NAME[bodyLang]} go out after ${followUpDays.join(", ")} days if they don't reply.` : "";
    if (!confirm(`Send this ${NAME[bodyLang]} email to ${to}${cc ? ` (cc ${cc})` : ""} now?${fu}`)) return;
    start(async () => {
      setBusy("send");
      const r = await sendFirstEmail(id, { to, cc: cc || undefined, subject, body, model, autoFollowUp: auto, tone });
      setBusy(null);
      if (!r.ok) return setMsg(r.error);
      setSent({ to, language: r.data.language, followUps: r.data.followUps }); setMsg(null);
    });
  };

  if (blocked) return <p className="rounded-xl bg-rose-500/10 p-3 text-sm text-rose-200">This company is marked "{blocked}", so outreach is switched off.</p>;
  if (sent) return (
    <div className="space-y-3 rounded-xl bg-emerald-500/10 p-4 text-sm text-emerald-100">
      <p>Sent to {sent.to} in {NAME[sent.language]}.{sent.followUps ? ` ${sent.followUps} follow-ups in ${NAME[sent.language]} are queued below; edit or cancel any of them.` : ""}</p>
      {next && <Link href={`/prospects/${next.id}`} className="btn-primary w-full justify-center py-3 sm:w-auto"><span className="truncate" dir="auto">Next: {next.company}</span> <ArrowRight size={16} /></Link>}
      {next && <p className="text-xs text-emerald-200/70">{next.left - 1 > 0 ? `${next.left - 1} more after that in your list to contact.` : "That's the last one in your list to contact."}</p>}
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2"><span className="text-xs font-medium uppercase tracking-[.08em] text-zinc-400">Language</span><Pills label="Email language" value={language} options={LANGS} onChange={setLanguage} disabled={p} /></div>
        <div className="flex items-center gap-2"><span className="text-xs font-medium uppercase tracking-[.08em] text-zinc-400">Tone</span><Pills label="Tone" value={tone} options={TONES} onChange={setTone} disabled={p} /></div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className="label">To</label><input value={to} onChange={(e) => setTo(e.target.value)} className="input" placeholder="name@company.com" inputMode="email" /></div>
        <div><label className="label">Cc</label><input value={cc} onChange={(e) => setCc(e.target.value)} className="input" placeholder="optional" inputMode="email" /></div>
      </div>
      {!writing ? (
        <div className="space-y-2">
          {earlier && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5 text-sm">
              <span className="text-zinc-400">There&apos;s an {NAME[language]} draft for this company from the earlier tool.</span>
              <button type="button" className="btn-ghost py-1" onClick={() => takeEarlier(earlier)}>Use it</button>
            </div>
          )}
          <button onClick={gen} disabled={p} className="btn-primary w-full py-3">{busy === "write" ? <Loader2 size={16} className="animate-spin" /> : <PenLine size={16} />} {busy === "write" ? `Writing in ${NAME[language]}...` : `Write the email in ${NAME[language]}`}</button>
          <button onClick={() => { setSubject(" "); setBody(" "); }} className="w-full text-center text-xs text-zinc-500 hover:text-zinc-300">or write it myself</button>
        </div>
      ) : (
        <>
          <div><label className="label">Subject</label><input value={subject} onChange={(e) => setSubject(e.target.value)} dir={language === "ar" ? "rtl" : "auto"} className="input" /></div>
          <div><label className="label">Message</label><textarea value={body} onChange={(e) => setBody(e.target.value)} dir={language === "ar" ? "rtl" : "auto"} rows={12} className="input leading-relaxed" /></div>
          {body.trim().length > 20 && bodyLang !== language && (
            <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-300/10 p-3 text-sm text-amber-100">
              <Languages size={15} /> This email is in {NAME[bodyLang]}, and you picked {NAME[language]}.
              <button type="button" onClick={gen} disabled={p} className="btn-ghost py-1 text-sm">Rewrite in {NAME[language]}</button>
            </p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input value={extra} onChange={(e) => setExtra(e.target.value)} dir="auto" className="input" placeholder="Want changes? e.g. shorter, mention Ramadan, more formal" />
            <button onClick={gen} disabled={p} className="btn-ghost shrink-0">{busy === "write" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Rewrite</button>
          </div>
          <label className="flex items-start gap-2 text-sm text-zinc-300"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="mt-0.5 accent-brand" />
            <span>Follow up automatically after {followUpDays.join(", ")} days if there&apos;s no reply<span className="block text-xs text-zinc-500">Written in {NAME[bodyLang]}, like this email.</span></span></label>
          <button onClick={send} disabled={p} className="btn-primary w-full py-3">{busy === "send" ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {busy === "send" ? "Sending..." : "Send from my email"}</button>
        </>
      )}
      {msg && <p className="text-sm text-amber-300">{msg}</p>}
    </div>
  );
}
