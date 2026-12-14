"use client";
import { useState, useTransition } from "react";
import { Languages, Loader2 } from "lucide-react";
import { updateScheduled, rewriteQueuedFollowUp } from "@/app/actions";
import { dayTime, langOf } from "@/lib/format";

const NAME = { ar: "Arabic", en: "English" } as const;

/** One queued follow-up. Flags it when it isn't in the language of the first email, with a one-tap rewrite. */
export function ScheduledEmail({ e, prospectId, threadLang }: { e: { id: string; subject: string; body: string; scheduled_at: string; step: number; lang_fix?: boolean }; prospectId: string; threadLang?: "ar" | "en" | null }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(e.body);
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const bodyLang = langOf(body);
  const wrong = !!threadLang && bodyLang !== threadLang;
  const rewrite = () => start(async () => {
    setErr(null);
    const r = await rewriteQueuedFollowUp(e.id);
    if (!r.ok) return setErr(r.error);
    setBody(r.data.body);
  });
  return (
    <div className={`rounded-xl border border-dashed p-3 ${wrong ? "border-amber-300/50" : "border-line"}`}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left text-sm">
        <span>Follow-up #{e.step} <span className="text-zinc-500">· {NAME[bodyLang]} · goes out {dayTime(e.scheduled_at)}</span></span>
        <span className="text-xs text-brand">{open ? "Close" : "Edit"}</span>
      </button>
      {wrong && threadLang && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-amber-100">
          <Languages size={14} /> Written in {NAME[bodyLang]}, but the first email was {NAME[threadLang]}.{e.lang_fix ? " It will be rewritten before it goes out." : ""}
          <button type="button" onClick={rewrite} disabled={p} className="btn-ghost py-1 text-xs">{p ? <Loader2 size={13} className="animate-spin" /> : null} Rewrite in {NAME[threadLang]} now</button>
        </div>
      )}
      {err && <p className="mt-2 text-sm text-coral">{err}</p>}
      {open && (
        <form key={body} action={(f) => start(() => updateScheduled(e.id, f))} className="mt-3 space-y-2">
          <input type="hidden" name="prospect_id" value={prospectId} />
          <input name="subject" defaultValue={e.subject} dir="auto" className="input" />
          <textarea name="body" defaultValue={body} rows={7} dir={bodyLang === "ar" ? "rtl" : "ltr"} className="input" />
          <input type="datetime-local" name="scheduled_at" className="input" />
          <div className="flex gap-2">
            <button className="btn-soft" disabled={p} name="action" value="save">Save</button>
            <button className="btn-ghost text-rose-300" disabled={p} name="action" value="cancel">Cancel this follow-up</button>
          </div>
        </form>
      )}
    </div>
  );
}
