"use client";
import { useRef, useState, useTransition } from "react";
import { Pin, PinOff, Pencil, Trash2, CornerDownLeft } from "lucide-react";
import { addNote, updateNote, deleteNote, pinNote, type Note } from "@/app/actions";
import { Avatar } from "@/components/ui";

const QUICK = ["Called, no answer", "Sent a WhatsApp", "Asked for our portfolio", "Follow up next week", "Not interested for now"];
const when = (d: string) => {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now"; if (s < 3600) return `${Math.floor(s / 60)}m ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
};

export function Notes({ prospectId, initial, meId, isLead, compact = false, onAdded }: { prospectId: string; initial: Note[]; meId: string; isLead: boolean; compact?: boolean; onAdded?: (n: Note) => void }) {
  const [notes, setNotes] = useState(initial);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  const ta = useRef<HTMLTextAreaElement>(null);

  const save = (body = text) => {
    if (!body.trim()) return;
    start(async () => {
      const r = await addNote(prospectId, body);
      if (!r.ok) return setErr(r.error);
      setErr(null); setText(""); onAdded?.(r.data); setNotes((n) => [r.data, ...n].sort((a, b) => Number(b.pinned) - Number(a.pinned)));
    });
  };
  const canChange = (n: Note) => n.author_id === meId || isLead;
  const sorted = [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || +new Date(b.created_at) - +new Date(a.created_at));

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-line bg-ink focus-within:border-zinc-500">
        <textarea ref={ta} value={text} onChange={(e) => setText(e.target.value)} rows={compact ? 2 : 3}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save(); } }}
          placeholder="Write a note. Ctrl or Cmd + Enter saves." className="block w-full resize-y rounded-2xl bg-transparent px-3.5 py-3 text-sm text-zinc-100 outline-none placeholder:text-zinc-500" />
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-2.5 py-2">
          {QUICK.slice(0, compact ? 3 : 5).map((qk) => (
            <button key={qk} type="button" disabled={p} onClick={() => save(qk)} className="chip border border-zinc-700 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200">{qk}</button>
          ))}
          <button type="button" onClick={() => save()} disabled={p || !text.trim()} className="btn-primary ml-auto py-1.5 text-xs"><CornerDownLeft size={13} /> Save note</button>
        </div>
      </div>
      {err && <p className="text-sm text-coral">{err}</p>}
      {sorted.length === 0 ? <p className="text-sm text-zinc-500">No notes yet.</p> : (
        <ul className="space-y-2">
          {sorted.map((n) => (
            <li key={n.id} className={`group rounded-2xl border px-3.5 py-3 ${n.pinned ? "border-citron/40 bg-citron/[.04]" : "border-line"}`}>
              <div className="mb-1.5 flex items-center gap-2 text-xs text-zinc-500">
                <Avatar name={n.author_name ?? "?"} color={n.author_color} size={20} />
                <span className="text-zinc-300">{n.author_name ?? "Someone"}</span>
                <span>{when(n.created_at)}</span>
                {n.pinned && <span className="chip border border-citron/40 py-0 text-[10px] text-citron">Pinned</span>}
                <span className="ml-auto flex gap-0.5 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
                  <button title={n.pinned ? "Unpin" : "Pin to top"} className="rounded-full p-1.5 hover:bg-raised hover:text-mineral" onClick={() => start(async () => { const r = await pinNote(n.id, !n.pinned); if (r.ok) setNotes((x) => x.map((y) => (y.id === n.id ? { ...y, pinned: !n.pinned } : y))); })}>{n.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
                  {canChange(n) && <button title="Edit" className="rounded-full p-1.5 hover:bg-raised hover:text-mineral" onClick={() => { setEditing(n.id); setDraft(n.body); }}><Pencil size={14} /></button>}
                  {canChange(n) && <button title="Delete" className="rounded-full p-1.5 hover:bg-raised hover:text-coral" onClick={() => { if (confirm("Delete this note?")) start(async () => { const r = await deleteNote(n.id); if (r.ok) setNotes((x) => x.filter((y) => y.id !== n.id)); else setErr(r.error); }); }}><Trash2 size={14} /></button>}
                </span>
              </div>
              {editing === n.id ? (
                <div className="space-y-2">
                  <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} className="input" autoFocus
                    onKeyDown={(e) => { if (e.key === "Escape") setEditing(null); }} />
                  <div className="flex gap-2">
                    <button className="btn-primary py-1.5 text-xs" disabled={p} onClick={() => start(async () => { const r = await updateNote(n.id, draft); if (r.ok) { setNotes((x) => x.map((y) => (y.id === n.id ? { ...y, body: draft } : y))); setEditing(null); } else setErr(r.error); })}>Save</button>
                    <button className="btn-ghost py-1.5 text-xs" onClick={() => setEditing(null)}>Cancel</button>
                  </div>
                </div>
              ) : <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200" dir="auto">{n.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
