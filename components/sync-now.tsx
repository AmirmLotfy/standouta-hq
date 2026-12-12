"use client";
import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { runTickNow } from "@/app/actions";
export function SyncNow() {
  const [p, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex items-center gap-2">
      {msg && <span className="text-xs text-zinc-400">{msg}</span>}
      <button disabled={p} onClick={() => start(async () => { const r = await runTickNow(); if (!r.ok) return setMsg(r.error); setMsg(r.data.note ? "Email isn't connected yet" : `${r.data.replies} replies, ${r.data.sent} follow-ups sent`); })} className="btn-ghost"><RefreshCw size={15} className={p ? "animate-spin" : ""} /> Check inbox now</button>
    </div>
  );
}
