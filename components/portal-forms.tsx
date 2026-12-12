"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send, Plus, X, CalendarPlus } from "lucide-react";
import { portalLogin, portalForgot, portalSetPassword, portalNewRequest, portalComment, portalRequestMeeting, portalCancelMeeting } from "@/app/portal-actions";
import type { PortalWords } from "@/lib/portal-i18n";

export const pInput = "w-full rounded-xl border border-[#cfd0c8] bg-white px-3.5 py-2.5 text-[15px] text-[#20211f] outline-none placeholder:text-[#9b9c94] focus:border-[#20211f]";
export const pBtn = "inline-flex items-center justify-center gap-2 rounded-full bg-[#20211f] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-40";
export const pGhost = "inline-flex items-center justify-center gap-2 rounded-full border border-[#cfd0c8] px-4 py-2 text-sm text-[#20211f] hover:border-[#20211f]";
const Err = ({ e }: { e: string | null }) => (e ? <p className="text-sm text-[#b23a2a]" role="alert">{e}</p> : null);

export function PortalLogin() {
  const r = useRouter();
  const [mode, setMode] = useState<"in" | "forgot" | "sent">("in");
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  if (mode === "sent") return <p className="text-sm text-[#55564f]">If that email has portal access, a link to set a new password is on its way. It works for 2 hours.</p>;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); start(async () => {
      if (mode === "forgot") { await portalForgot(email); setMode("sent"); return; }
      const res = await portalLogin(email, pw); if (!res.ok) return setErr(res.error); r.push("/portal"); r.refresh();
    }); }}>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" required className={pInput} />
      {mode === "in" && <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoComplete="current-password" required className={pInput} />}
      <Err e={err} />
      <button disabled={p} className={`${pBtn} w-full`}>{p && <Loader2 size={15} className="animate-spin" />}{mode === "in" ? "Sign in" : "Email me a link"}</button>
      <button type="button" onClick={() => { setMode(mode === "in" ? "forgot" : "in"); setErr(null); }} className="w-full text-center text-sm text-[#6d6e67] hover:text-[#20211f]">{mode === "in" ? "Forgot your password?" : "Back to sign in"}</button>
    </form>
  );
}

export function PortalSetPassword({ token, ar }: { token: string; ar: boolean }) {
  const r = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (pw !== pw2) return setErr(ar ? "كلمتا المرور غير متطابقتين." : "The two passwords don't match."); start(async () => { const res = await portalSetPassword(token, pw); if (!res.ok) return setErr(res.error); r.push("/portal"); r.refresh(); }); }}>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={ar ? "كلمة مرور جديدة (١٠ أحرف على الأقل)" : "New password (at least 10 characters)"} autoComplete="new-password" required minLength={10} className={pInput} />
      <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder={ar ? "أعد كتابتها" : "Type it again"} autoComplete="new-password" required className={pInput} />
      <Err e={err} />
      <button disabled={p} className={`${pBtn} w-full`}>{p && <Loader2 size={15} className="animate-spin" />}{ar ? "حفظ والدخول" : "Save and continue"}</button>
    </form>
  );
}

export function NewRequest({ w, projects, defaultProject, open: startOpen = false }: { w: PortalWords; projects: { id: string; name: string }[]; defaultProject?: string; open?: boolean }) {
  const r = useRouter();
  const [open, setOpen] = useState(startOpen);
  const [v, setV] = useState({ title: "", body: "", links: "", kind: "edit", priority: "normal", project_id: defaultProject ?? projects[0]?.id ?? "" });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [p, start] = useTransition();
  if (!open) return <button onClick={() => { setOpen(true); setOk(false); }} className={pBtn}><Plus size={15} /> {w.newRequest}</button>;
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{w.newRequest}</h3><button onClick={() => setOpen(false)} aria-label={w.cancel}><X size={18} /></button></div>
      {ok ? <p className="text-sm text-[#3e5f0b]">{w.sentOk}</p> : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">{Object.entries(w.kinds).map(([k, l]) => <button key={k} onClick={() => setV({ ...v, kind: k })} className={`rounded-full px-3 py-1.5 text-sm ${v.kind === k ? "bg-[#20211f] text-white" : "border border-[#cfd0c8]"}`}>{l}</button>)}</div>
          <input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} dir="auto" placeholder={w.reqTitle} className={pInput} />
          <textarea value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} rows={5} dir="auto" placeholder={w.reqBody} className={pInput} />
          <input value={v.links} onChange={(e) => setV({ ...v, links: e.target.value })} placeholder={w.reqLinks} className={pInput} />
          <div className="grid gap-3 sm:grid-cols-2">
            {projects.length > 0 && <label className="text-sm text-[#6d6e67]">{w.project}<select value={v.project_id} onChange={(e) => setV({ ...v, project_id: e.target.value })} className={`${pInput} mt-1`}><option value="">{w.none_project}</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
            <label className="text-sm text-[#6d6e67]">{w.priority}<select value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value })} className={`${pInput} mt-1`}>{Object.entries(w.priorities).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          </div>
          <Err e={err} />
          <button disabled={p} onClick={() => start(async () => { const res = await portalNewRequest(v); if (!res.ok) return setErr(res.error); setOk(true); setV({ ...v, title: "", body: "", links: "" }); r.refresh(); })} className={pBtn}>{p ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {w.send}</button>
        </div>
      )}
    </div>
  );
}

export function ReplyBox({ id, w }: { id: string; w: PortalWords }) {
  const r = useRouter();
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  return (
    <div className="space-y-2">
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} dir="auto" placeholder={w.reply} className={pInput} />
      <Err e={err} />
      <button disabled={p || !text.trim()} onClick={() => start(async () => { const res = await portalComment(id, text); if (!res.ok) return setErr(res.error); setText(""); r.refresh(); })} className={pBtn}>{p ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {w.send}</button>
    </div>
  );
}

export function MeetingRequest({ w, projects }: { w: PortalWords; projects: { id: string; name: string }[] }) {
  const r = useRouter();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ topic: "", details: "", mode: "online", minutes: 30, project_id: "", options: ["", "", ""] });
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [p, start] = useTransition();
  if (!open) return <button onClick={() => { setOpen(true); setOk(false); }} className={pBtn}><CalendarPlus size={15} /> {w.askMeeting}</button>;
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">{w.askMeeting}</h3><button onClick={() => setOpen(false)} aria-label={w.cancel}><X size={18} /></button></div>
      {ok ? <p className="text-sm text-[#3e5f0b]">{w.sentOk}</p> : (
        <div className="space-y-3">
          <input value={v.topic} onChange={(e) => setV({ ...v, topic: e.target.value })} dir="auto" placeholder={w.meetTopic} className={pInput} />
          <textarea value={v.details} onChange={(e) => setV({ ...v, details: e.target.value })} rows={2} dir="auto" placeholder={w.meetDetails} className={pInput} />
          <div className="flex flex-wrap gap-1.5">{Object.entries(w.modes).map(([k, l]) => <button key={k} onClick={() => setV({ ...v, mode: k })} className={`rounded-full px-3 py-1.5 text-sm ${v.mode === k ? "bg-[#20211f] text-white" : "border border-[#cfd0c8]"}`}>{l}</button>)}</div>
          <div>
            <div className="mb-1 text-sm text-[#6d6e67]">{w.meetTimes}</div>
            <div className="grid gap-2 sm:grid-cols-3">{v.options.map((o, i) => <input key={i} type="datetime-local" value={o} onChange={(e) => setV({ ...v, options: v.options.map((x, n) => (n === i ? e.target.value : x)) })} className={pInput} />)}</div>
            <div className="mt-1 text-xs text-[#9b9c94]">{w.timesNote}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-[#6d6e67]">{w.meetLength}<select value={v.minutes} onChange={(e) => setV({ ...v, minutes: Number(e.target.value) })} className={`${pInput} mt-1`}>{[15, 30, 45, 60].map((m) => <option key={m} value={m}>{m} {w.minutes}</option>)}</select></label>
            {projects.length > 0 && <label className="text-sm text-[#6d6e67]">{w.project}<select value={v.project_id} onChange={(e) => setV({ ...v, project_id: e.target.value })} className={`${pInput} mt-1`}><option value="">{w.none_project}</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
          </div>
          <Err e={err} />
          <button disabled={p} onClick={() => start(async () => { const res = await portalRequestMeeting({ ...v, options: v.options.filter(Boolean).map((x) => new Date(x).toISOString()) }); if (!res.ok) return setErr(res.error); setOk(true); r.refresh(); })} className={pBtn}>{p ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} {w.requestMeeting}</button>
        </div>
      )}
    </div>
  );
}

export function CancelMeeting({ id, w }: { id: string; w: PortalWords }) {
  const r = useRouter();
  const [p, start] = useTransition();
  return <button disabled={p} onClick={() => confirm(w.cancel + "?") && start(async () => { await portalCancelMeeting(id); r.refresh(); })} className="text-xs text-[#6d6e67] underline hover:text-[#b23a2a]">{w.cancel}</button>;
}
