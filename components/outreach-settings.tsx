"use client";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { saveMyPrefs, saveWriterRules } from "@/app/actions";
import { Pills, LANGS, TONES, type Lang, type Tone } from "@/components/outreach-context";

type Prefs = {
  email_language: Lang; tone: Tone; sign_name_ar: string; sign_title_ar: string; writer_notes: string;
  auto_follow_up: boolean; list_view: "table" | "board" | "cards"; hide_finished: boolean;
};

function SaveButton({ busy, saved, onClick, label = "Save" }: { busy: boolean; saved: boolean; onClick: () => void; label?: string }) {
  return <button type="button" onClick={onClick} disabled={busy} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : saved ? <Check size={15} /> : null} {saved ? "Saved" : label}</button>;
}
function useSaver() {
  const [busy, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => start(async () => {
    setErr(null);
    const r = await fn();
    if (!r.ok) return setErr(r.error ?? "Couldn't save");
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  });
  return { busy, saved, err, run };
}

/** Your own defaults for emails to prospects: language, tone, Arabic sign-off, how you like to write, follow-ups. */
export function EmailSettings({ prefs, firstName, title, teamRules }: { prefs: Prefs; firstName: string; title: string | null; teamRules: string | null }) {
  const [v, setV] = useState(prefs);
  const s = useSaver();
  const set = <K extends keyof Prefs>(k: K, x: Prefs[K]) => setV((o) => ({ ...o, [k]: x }));
  return (
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <div className="label">Language for new emails</div>
          <Pills label="Language for new emails" value={v.email_language} options={LANGS} onChange={(x) => set("email_language", x)} />
          <p className="mt-1.5 text-xs text-zinc-500">Each prospect page opens on this. You can switch it for any company before writing, and that company keeps your choice.</p>
        </div>
        <div>
          <div className="label">Tone</div>
          <Pills label="Tone" value={v.tone} options={TONES} onChange={(x) => set("tone", x)} />
          <p className="mt-1.5 text-xs text-zinc-500">{TONES.find((t) => t.key === v.tone)?.hint}. You can change it per email too.</p>
        </div>
      </div>
      <div>
        <div className="label">How you sign Arabic emails</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input value={v.sign_name_ar} onChange={(e) => set("sign_name_ar", e.target.value)} dir="rtl" placeholder={`Your name in Arabic (otherwise "${firstName}")`} className="input" />
          <input value={v.sign_title_ar} onChange={(e) => set("sign_title_ar", e.target.value)} dir="rtl" placeholder={`Your title in Arabic (otherwise "${title ?? "your title"}")`} className="input" />
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">English emails are signed {firstName}{title ? `, ${title}` : ""}, then Standouta.</p>
      </div>
      <div>
        <label className="label" htmlFor="writer-notes">How you like your emails written</label>
        <textarea id="writer-notes" value={v.writer_notes} onChange={(e) => set("writer_notes", e.target.value)} rows={3} dir="auto" maxLength={600} className="input"
          placeholder="e.g. Keep it under 100 words. Use the company's name in the first line. Ask for a 15-minute call, never a meeting." />
        <p className="mt-1.5 text-xs text-zinc-500">Claude follows this in every email you write, after the team&apos;s rules.</p>
      </div>
      {teamRules && <div className="rounded-xl border border-line p-3 text-sm"><div className="label">Team rules for every email</div><p className="whitespace-pre-wrap text-zinc-300" dir="auto">{teamRules}</p></div>}
      <label className="flex items-start gap-2 text-sm text-zinc-300">
        <input type="checkbox" checked={v.auto_follow_up} onChange={(e) => set("auto_follow_up", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#e5f06a]" />
        <span>Tick &quot;Follow up automatically&quot; for me<span className="block text-xs text-zinc-500">You can still untick it on any email. Follow-ups are written in the same language as the email you send.</span></span>
      </label>
      {s.err && <p className="text-sm text-coral">{s.err}</p>}
      <SaveButton busy={s.busy} saved={s.saved} onClick={() => s.run(() => saveMyPrefs({ email_language: v.email_language, tone: v.tone, sign_name_ar: v.sign_name_ar, sign_title_ar: v.sign_title_ar, writer_notes: v.writer_notes, auto_follow_up: v.auto_follow_up }))} />
    </div>
  );
}

/** How the prospects list opens for you. */
export function ListSettings({ prefs }: { prefs: Prefs }) {
  const [v, setV] = useState(prefs);
  const s = useSaver();
  return (
    <div className="space-y-4">
      <div>
        <div className="label">Open the list as</div>
        <Pills label="Open the list as" value={v.list_view} options={[{ key: "table", label: "Table" }, { key: "board", label: "Board" }, { key: "cards", label: "Cards" }]} onChange={(x) => setV((o) => ({ ...o, list_view: x }))} />
      </div>
      <label className="flex items-start gap-2 text-sm text-zinc-300">
        <input type="checkbox" checked={v.hide_finished} onChange={(e) => setV((o) => ({ ...o, hide_finished: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#e5f06a]" />
        <span>Hide finished companies (Lost, Invalid and No need)<span className="block text-xs text-zinc-500">They come back when you filter for those stages, and a line under the search shows how many are hidden.</span></span>
      </label>
      {s.err && <p className="text-sm text-coral">{s.err}</p>}
      <SaveButton busy={s.busy} saved={s.saved} onClick={() => s.run(() => saveMyPrefs({ list_view: v.list_view, hide_finished: v.hide_finished }))} />
    </div>
  );
}

/** Amir and Nouran: rules Claude follows in every email the team writes. */
export function WriterRules({ initial }: { initial: string }) {
  const [v, setV] = useState(initial);
  const s = useSaver();
  return (
    <div className="space-y-3">
      <textarea value={v} onChange={(e) => setV(e.target.value)} rows={4} dir="auto" maxLength={1500} className="input"
        placeholder="e.g. Never promise prices or timelines. Keep Arabic emails formal. Suggest a 15-minute call, not a meeting." />
      <p className="text-xs text-zinc-500">Everyone sees these on their Settings page. Each person can add their own style on top.</p>
      {s.err && <p className="text-sm text-coral">{s.err}</p>}
      <SaveButton busy={s.busy} saved={s.saved} onClick={() => s.run(() => saveWriterRules(v))} label="Save rules" />
    </div>
  );
}
