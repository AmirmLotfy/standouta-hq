"use client";
import { useState, useTransition } from "react";
import { updateScheduled } from "@/app/actions";
import { dayTime, isArabic } from "@/lib/format";

export function ScheduledEmail({ e, prospectId }: { e: { id: string; subject: string; body: string; scheduled_at: string; step: number }; prospectId: string }) {
  const [open, setOpen] = useState(false);
  const [p, start] = useTransition();
  return (
    <div className="rounded-xl border border-dashed border-line p-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between text-left text-sm">
        <span>Follow-up #{e.step} <span className="text-zinc-500">· goes out {dayTime(e.scheduled_at)}</span></span>
        <span className="text-xs text-brand">{open ? "Close" : "Edit"}</span>
      </button>
      {open && (
        <form action={(f) => start(() => updateScheduled(e.id, f))} className="mt-3 space-y-2">
          <input type="hidden" name="prospect_id" value={prospectId} />
          <input name="subject" defaultValue={e.subject} className="input" />
          <textarea name="body" defaultValue={e.body} rows={7} dir={isArabic(e.body) ? "rtl" : "ltr"} className="input" />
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
