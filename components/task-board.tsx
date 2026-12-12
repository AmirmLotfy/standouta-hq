"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, LayoutGrid, List, Search, X, Check, Clock, MessageSquare, Link2, Wand2, Trash2, Pencil, Loader2, CalendarClock, Lock, ArrowRight } from "lucide-react";
import { Dialog } from "@/components/doc-editor";
import { Avatar } from "@/components/ui";
import { createTask, updateTask, moveTask, toggleStep, deleteTask, addTaskComment, loadTask, aiPlanTask, findRefs, type ChecklistItem, type TaskInput } from "@/app/team-actions";

export type BoardTask = {
  id: string; title: string; notes: string | null; status: Status; priority: number; due_at: string | null; labels: string[]; checklist: ChecklistItem[]; links: string[];
  assignee_id: string | null; assignee: string | null; color: string | null; avatar_v: string | null; prospect_id: string | null; company: string | null;
  client_id: string | null; client: string | null; project: string | null; comments: number; created_by: string | null; is_private: boolean; estimate_hours: number | null; done_at: string | null;
};
type Person = { user_id: string; full_name: string; color: string; avatar_v: string | null };
type Status = "todo" | "doing" | "review" | "done";
const COLS: { key: Status; label: string }[] = [{ key: "todo", label: "To do" }, { key: "doing", label: "Doing" }, { key: "review", label: "For review" }, { key: "done", label: "Done" }];
export const PRIO: Record<number, { label: string; cls: string }> = {
  1: { label: "P1 Urgent", cls: "bg-coral/15 text-coral" }, 2: { label: "P2 High", cls: "bg-citron/15 text-citron" },
  3: { label: "P3 Normal", cls: "bg-raised text-zinc-400" }, 4: { label: "P4 Low", cls: "bg-raised text-zinc-500" },
};
const cairo = (d: string) => new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Cairo", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dueLabel = (d: string | null) => {
  if (!d) return null;
  const t = new Date(d).getTime(), now = Date.now();
  const days = Math.round((new Date(new Date(d).toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 864e5);
  return { text: days === 0 ? "Today" : days === 1 ? "Tomorrow" : days === -1 ? "Yesterday" : new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" }), late: t < now };
};
const toLocalInput = (d: string | null) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "");

export function TaskBoard({ tasks, team, me, openId }: { tasks: BoardTask[]; team: Person[]; me: { id: string; lead: boolean; owner: boolean }; openId?: string | null }) {
  const router = useRouter();
  const [view, setView] = useState<"board" | "list">(() => (typeof window !== "undefined" && localStorage.getItem("hq-task-view") === "list" ? "list" : "board"));
  const [who, setWho] = useState<string>(me.lead ? "all" : me.id);
  const [label, setLabel] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [editing, setEditing] = useState<BoardTask | "new" | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [, start] = useTransition();
  const [local, setLocal] = useState(tasks);
  useEffect(() => setLocal(tasks), [tasks]);
  useEffect(() => { localStorage.setItem("hq-task-view", view); }, [view]);

  const labels = useMemo(() => [...new Set(local.flatMap((t) => t.labels))].sort(), [local]);
  const shown = local.filter((t) => (who === "all" || t.assignee_id === who) && (!label || t.labels.includes(label)) && (!term || `${t.title} ${t.company ?? ""} ${t.client ?? ""}`.toLowerCase().includes(term.toLowerCase())));
  const canMove = (t: BoardTask) => me.lead || t.assignee_id === me.id;
  const move = (id: string, status: Status) => {
    setLocal((l) => l.map((t) => (t.id === id ? { ...t, status } : t)));
    start(async () => { try { await moveTask(id, status); } catch (e) { alert(e instanceof Error ? e.message : "Couldn't move it"); } router.refresh(); });
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-line p-0.5">
          <button onClick={() => setView("board")} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${view === "board" ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}><LayoutGrid size={13} /> Board</button>
          <button onClick={() => setView("list")} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs ${view === "list" ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}><List size={13} /> List</button>
        </div>
        {me.lead && (
          <div className="flex items-center gap-1">
            <button onClick={() => setWho("all")} className={`chip py-1.5 ${who === "all" ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>Everyone</button>
            {team.map((p) => (
              <button key={p.user_id} onClick={() => setWho(who === p.user_id ? "all" : p.user_id)} title={p.full_name} className={`rounded-full ${who === p.user_id ? "ring-2 ring-citron" : "opacity-70 hover:opacity-100"}`}>
                <Avatar name={p.full_name} color={p.color} id={p.user_id} v={p.avatar_v} size={28} />
              </button>
            ))}
          </div>
        )}
        {labels.length > 0 && <div className="flex flex-wrap gap-1">{labels.map((l) => <button key={l} onClick={() => setLabel(label === l ? null : l)} className={`chip py-1 text-[11px] ${label === l ? "bg-blue/20 text-blue" : "bg-raised text-zinc-400"}`}>#{l}</button>)}</div>}
        <div className="relative ml-auto min-w-[160px] flex-1 sm:max-w-[220px]"><Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" /><input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search tasks" className="input rounded-full py-1.5 pl-9 text-sm" /></div>
        {me.lead && <button onClick={() => setEditing("new")} className="btn-primary py-1.5 text-sm"><Plus size={15} /> New task</button>}
      </div>

      {view === "board" ? (
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
          {COLS.map((c) => {
            const items = shown.filter((t) => t.status === c.key);
            return (
              <div key={c.key} onDragOver={(e) => dragging && e.preventDefault()} onDrop={() => { if (dragging) { const t = local.find((x) => x.id === dragging); if (t && t.status !== c.key && canMove(t)) move(dragging, c.key); } setDragging(null); }}
                className={`w-[78vw] shrink-0 snap-start rounded-2xl border border-line bg-white/[.015] p-2 md:w-auto ${dragging ? "border-dashed" : ""}`}>
                <div className="mb-2 flex items-center justify-between px-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-zinc-500"><span>{c.label}</span><span>{items.length}</span></div>
                <div className="space-y-2">
                  {items.map((t) => <Card key={t.id} t={t} onOpen={() => setOpen(t.id)} draggable={canMove(t)} onDrag={(v) => setDragging(v ? t.id : null)} />)}
                  {items.length === 0 && <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-zinc-600">{c.key === "review" ? "Finished work waits here for a check" : "Nothing here"}</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <ListView tasks={shown} onOpen={setOpen} onToggle={(t) => canMove(t) && move(t.id, t.status === "done" ? "todo" : "done")} canMove={canMove} />
      )}

      {open && <Drawer id={open} me={me} team={team} onClose={() => { setOpen(null); router.replace("/tasks", { scroll: false }); }} onEdit={(t) => setEditing(t)} onChanged={() => router.refresh()} />}
      {editing && <TaskForm task={editing === "new" ? null : editing} team={team} me={me} onClose={() => setEditing(null)} onSaved={(id) => { setEditing(null); setOpen(id); router.refresh(); }} />}
    </div>
  );
}

function Card({ t, onOpen, draggable, onDrag }: { t: BoardTask; onOpen: () => void; draggable: boolean; onDrag: (v: boolean) => void }) {
  const due = dueLabel(t.due_at);
  const done = t.checklist.filter((c) => c.done).length;
  return (
    <button draggable={draggable} onDragStart={() => onDrag(true)} onDragEnd={() => onDrag(false)} onClick={onOpen}
      className="block w-full rounded-xl border border-line bg-panel p-3 text-left transition hover:border-zinc-600">
      <div className="mb-1.5 flex flex-wrap items-center gap-1">
        {t.priority <= 2 && <span className={`chip py-0 text-[10px] ${PRIO[t.priority].cls}`}>{PRIO[t.priority].label.split(" ")[0]}</span>}
        {t.labels.slice(0, 3).map((l) => <span key={l} className="text-[10px] text-blue">#{l}</span>)}
        {t.is_private && <Lock size={11} className="text-zinc-500" />}
      </div>
      <div className={`text-sm leading-snug ${t.status === "done" ? "text-zinc-500 line-through" : ""}`} dir="auto">{t.title}</div>
      {(t.company || t.client) && <div className="mt-1 truncate text-[11px] text-zinc-500">{t.company ?? t.client}</div>}
      <div className="mt-2 flex items-center gap-2.5 text-[11px] text-zinc-500">
        {due && <span className={`inline-flex items-center gap-1 ${due.late && t.status !== "done" ? "text-coral" : ""}`}><Clock size={11} />{due.text}</span>}
        {t.checklist.length > 0 && <span className={`inline-flex items-center gap-1 ${done === t.checklist.length ? "text-emerald-400" : ""}`}><Check size={11} />{done}/{t.checklist.length}</span>}
        {t.comments > 0 && <span className="inline-flex items-center gap-1"><MessageSquare size={11} />{t.comments}</span>}
        <span className="ml-auto">{t.assignee && <Avatar name={t.assignee} color={t.color} id={t.assignee_id} v={t.avatar_v} size={20} />}</span>
      </div>
    </button>
  );
}

function ListView({ tasks, onOpen, onToggle, canMove }: { tasks: BoardTask[]; onOpen: (id: string) => void; onToggle: (t: BoardTask) => void; canMove: (t: BoardTask) => boolean }) {
  const now = Date.now();
  const late = (t: BoardTask) => t.due_at && new Date(t.due_at).getTime() < now && t.status !== "done";
  const groups = [
    { label: "Overdue", items: tasks.filter(late) },
    { label: "For review", items: tasks.filter((t) => t.status === "review" && !late(t)) },
    { label: "Doing", items: tasks.filter((t) => t.status === "doing" && !late(t)) },
    { label: "To do", items: tasks.filter((t) => t.status === "todo" && !late(t)) },
    { label: "Done", items: tasks.filter((t) => t.status === "done") },
  ].filter((g) => g.items.length);
  if (!groups.length) return <p className="py-10 text-center text-sm text-zinc-500">No tasks here.</p>;
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.label}>
          <h2 className={`mb-2 text-xs font-semibold uppercase tracking-wide ${g.label === "Overdue" ? "text-coral" : "text-zinc-500"}`}>{g.label} · {g.items.length}</h2>
          <div className="card divide-y divide-line">
            {g.items.map((t) => {
              const due = dueLabel(t.due_at);
              return (
                <div key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                  <button disabled={!canMove(t)} onClick={() => onToggle(t)} aria-label={t.status === "done" ? "Mark as not done" : "Mark as done"}
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${t.status === "done" ? "border-emerald-400 bg-emerald-400/20 text-emerald-300" : "border-zinc-600 hover:border-citron"}`}>{t.status === "done" && <Check size={13} />}</button>
                  <button onClick={() => onOpen(t.id)} className="min-w-0 flex-1 text-left">
                    <div className={`truncate text-sm ${t.status === "done" ? "text-zinc-500 line-through" : ""}`} dir="auto">{t.priority <= 2 && <span className={`mr-1.5 chip py-0 text-[10px] ${PRIO[t.priority].cls}`}>{PRIO[t.priority].label.split(" ")[0]}</span>}{t.title}</div>
                    <div className="truncate text-[11px] text-zinc-500">{[t.company ?? t.client, due?.text, t.checklist.length ? `${t.checklist.filter((c) => c.done).length}/${t.checklist.length} steps` : null, t.labels.map((l) => `#${l}`).join(" ")].filter(Boolean).join(" · ")}</div>
                  </button>
                  {t.assignee && <Avatar name={t.assignee} color={t.color} id={t.assignee_id} v={t.avatar_v} size={24} />}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

type Loaded = { task: BoardTask & { creator: string | null; assignee_color: string | null; started_at: string | null; created_at: string }; comments: { id: string; body: string; created_at: string; author_id: string; author: string | null; color: string | null }[] };

function Drawer({ id, me, team, onClose, onEdit, onChanged }: { id: string; me: { id: string; lead: boolean; owner: boolean }; team: Person[]; onClose: () => void; onEdit: (t: BoardTask) => void; onChanged: () => void }) {
  const [data, setData] = useState<Loaded | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [busy, start] = useTransition();
  const reload = () => loadTask(id).then((d) => setData(d as Loaded)).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't open this task"));
  useEffect(() => { reload(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const t = data?.task;
  const mine = !!t && (me.lead || t.assignee_id === me.id);
  const act = (fn: () => Promise<unknown>) => start(async () => { try { await fn(); await reload(); onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "That didn't work"); } });
  const person = (uid: string | null) => team.find((p) => p.user_id === uid);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} className="flex h-full w-full max-w-lg flex-col border-l border-line bg-panel">
        <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3">
          <span className="text-xs text-zinc-500">{t ? `Added by ${t.creator ?? "someone"} · ${cairo(t.created_at)}` : " "}</span>
          <div className="flex items-center gap-1">
            {t && me.lead && <button onClick={() => onEdit(t)} className="rounded-full p-2 text-zinc-400 hover:bg-raised" title="Edit"><Pencil size={16} /></button>}
            {t && me.lead && <button onClick={() => confirm("Remove this task?") && act(async () => { await deleteTask(id); onClose(); })} className="rounded-full p-2 text-zinc-400 hover:bg-raised hover:text-coral" title="Remove"><Trash2 size={16} /></button>}
            <button onClick={onClose} className="rounded-full p-2 text-zinc-400 hover:bg-raised" aria-label="Close"><X size={18} /></button>
          </div>
        </div>
        {err ? <p className="p-6 text-sm text-coral">{err}</p> : !t ? <div className="grid flex-1 place-items-center"><Loader2 className="animate-spin text-zinc-500" /></div> : (
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div>
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <span className={`chip py-0.5 text-[11px] ${PRIO[t.priority]?.cls}`}>{PRIO[t.priority]?.label}</span>
                {t.labels.map((l) => <span key={l} className="chip bg-blue/10 py-0.5 text-[11px] text-blue">#{l}</span>)}
                {t.is_private && <span className="chip bg-raised py-0.5 text-[11px] text-zinc-400"><Lock size={10} /> Private</span>}
              </div>
              <h2 className="text-xl font-semibold leading-snug" dir="auto">{t.title}</h2>
            </div>
            <div className="flex flex-wrap gap-1 rounded-full border border-line p-1">
              {COLS.map((c) => (
                <button key={c.key} disabled={!mine || busy} onClick={() => act(() => moveTask(id, c.key))}
                  className={`flex-1 rounded-full px-2 py-1.5 text-xs transition ${t.status === c.key ? "bg-mineral font-medium text-[#20211f]" : "text-zinc-400 enabled:hover:text-zinc-100 disabled:opacity-60"}`}>{c.label}</button>
              ))}
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="label">Who</dt><dd className="mt-1 flex items-center gap-2">{t.assignee ? <><Avatar name={t.assignee} color={t.assignee_color} id={t.assignee_id} v={person(t.assignee_id)?.avatar_v} size={22} />{t.assignee}</> : "Nobody yet"}</dd></div>
              <div><dt className="label">Due</dt><dd className={`mt-1 ${t.due_at && new Date(t.due_at).getTime() < Date.now() && t.status !== "done" ? "text-coral" : ""}`}>{t.due_at ? cairo(t.due_at) : "No date"}</dd></div>
              {(t.company || t.client || t.project) && <div className="col-span-2"><dt className="label">For</dt><dd className="mt-1 flex flex-wrap gap-2">
                {t.company && <Link href={`/prospects/${t.prospect_id}`} className="inline-flex items-center gap-1 text-citron hover:underline">{t.company}<ArrowRight size={12} /></Link>}
                {t.client && <Link href={`/clients/${t.client_id}`} className="inline-flex items-center gap-1 text-citron hover:underline">{t.client}<ArrowRight size={12} /></Link>}
                {t.project && <span className="text-zinc-300">{t.project}</span>}
              </dd></div>}
              {t.estimate_hours != null && <div><dt className="label">Estimate</dt><dd className="mt-1">{Number(t.estimate_hours)} h</dd></div>}
              {t.started_at && <div><dt className="label">Started</dt><dd className="mt-1">{cairo(t.started_at)}</dd></div>}
            </dl>
            {t.notes && <div><div className="label mb-1">Details</div><p className="whitespace-pre-line text-sm leading-6 text-zinc-300" dir="auto">{t.notes}</p></div>}
            {t.checklist.length > 0 && (
              <div>
                <div className="label mb-2">Steps · {t.checklist.filter((c) => c.done).length}/{t.checklist.length}</div>
                <div className="mb-2 h-1 overflow-hidden rounded-full bg-raised"><div className="h-full bg-citron transition-all" style={{ width: `${(t.checklist.filter((c) => c.done).length / t.checklist.length) * 100}%` }} /></div>
                <ul className="space-y-1">
                  {t.checklist.map((c, i) => (
                    <li key={i}><button disabled={!mine || busy} onClick={() => act(() => toggleStep(id, i, !c.done))} className="flex w-full items-start gap-2.5 rounded-lg px-1 py-1 text-left text-sm hover:bg-raised disabled:hover:bg-transparent">
                      <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border ${c.done ? "border-emerald-400 bg-emerald-400/20 text-emerald-300" : "border-zinc-600"}`}>{c.done && <Check size={11} />}</span>
                      <span className={c.done ? "text-zinc-500 line-through" : ""} dir="auto">{c.text}</span>
                    </button></li>
                  ))}
                </ul>
              </div>
            )}
            {t.links.length > 0 && <div><div className="label mb-1">Links</div><ul className="space-y-1">{t.links.map((l) => <li key={l}><a href={l} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1.5 truncate text-sm text-blue hover:underline"><Link2 size={13} className="shrink-0" />{l.replace(/^https?:\/\//, "")}</a></li>)}</ul></div>}
            <div>
              <div className="label mb-2">Comments</div>
              <ul className="mb-3 space-y-3">
                {data!.comments.map((c) => (
                  <li key={c.id} className="flex gap-2.5"><Avatar name={c.author ?? "?"} color={c.color} id={c.author_id} v={person(c.author_id)?.avatar_v} size={26} />
                    <div className="min-w-0"><div className="text-xs text-zinc-500"><span className="text-zinc-300">{c.author}</span> · {cairo(c.created_at)}</div><p className="whitespace-pre-line text-sm text-zinc-200" dir="auto">{c.body}</p></div></li>
                ))}
                {data!.comments.length === 0 && <li className="text-xs text-zinc-600">No comments yet. Ask a question or share progress; mention someone with @name.</li>}
              </ul>
              <form onSubmit={(e) => { e.preventDefault(); const b = comment; setComment(""); act(() => addTaskComment(id, b)); }} className="flex items-end gap-2">
                <textarea value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit(); }} rows={2} placeholder="Write a comment" className="input flex-1 resize-none text-sm" dir="auto" />
                <button disabled={!comment.trim() || busy} className="btn-soft">Send</button>
              </form>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function TaskForm({ task, team, me, onClose, onSaved }: { task: BoardTask | null; team: Person[]; me: { id: string; lead: boolean; owner: boolean }; onClose: () => void; onSaved: (id: string) => void }) {
  const [f, setF] = useState<TaskInput & { prospect_label?: string | null; client_label?: string | null }>(() => task ? {
    title: task.title, notes: task.notes, assignee_id: task.assignee_id, due_at: toLocalInput(task.due_at), priority: task.priority, labels: task.labels, checklist: task.checklist, links: task.links,
    prospect_id: task.prospect_id, client_id: task.client_id, estimate_hours: task.estimate_hours, is_private: task.is_private, prospect_label: task.company, client_label: task.client,
  } : { title: "", notes: "", assignee_id: team.find((p) => p.user_id !== me.id)?.user_id ?? me.id, due_at: "", priority: 3, labels: [], checklist: [], links: [] });
  const [step, setStep] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [planning, setPlanning] = useState(false);
  const [saving, start] = useTransition();
  const [refTerm, setRefTerm] = useState("");
  const [refs, setRefs] = useState<{ id: string; label: string; kind: "prospect" | "client" }[]>([]);
  useEffect(() => { if (refTerm.trim().length < 2) { setRefs([]); return; } const h = setTimeout(() => findRefs(refTerm).then(setRefs), 250); return () => clearTimeout(h); }, [refTerm]);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));

  const plan = async () => {
    setPlanning(true); setMsg(null);
    const r = await aiPlanTask({ title: f.title, notes: f.notes, assignee: team.find((p) => p.user_id === f.assignee_id)?.full_name, prospect_id: f.prospect_id });
    setPlanning(false);
    if ("error" in r) return setMsg(r.error ?? null);
    const p = r.plan!;
    set({ title: p.title, notes: [f.notes, p.description].filter(Boolean).join("\n\n"), checklist: [...(f.checklist ?? []), ...p.checklist.map((text) => ({ text, done: false }))], labels: [...new Set([...(f.labels ?? []), ...p.labels])], estimate_hours: p.estimate_hours, priority: Math.min(4, Math.max(1, Math.round(p.priority))) });
    setMsg("Claude filled this in. Check it, change anything, then save.");
  };
  const save = () => start(async () => {
    try {
      const input = { ...f, due_at: f.due_at ? new Date(f.due_at).toISOString() : null };
      if (task) { await updateTask(task.id, input); onSaved(task.id); } else onSaved(await createTask(input));
    } catch (e) { setMsg(e instanceof Error ? e.message : "Couldn't save"); }
  });

  return (
    <Dialog title={task ? "Edit task" : "New task"} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex gap-2">
          <input autoFocus value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="What needs doing? A rough line is fine" className="input flex-1" dir="auto" />
          <button type="button" onClick={plan} disabled={planning || !f.title.trim()} className="btn-soft shrink-0" title="Claude turns it into a clear task with steps">{planning ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />} Plan it</button>
        </div>
        <textarea value={f.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} rows={3} placeholder="Why it matters and what done looks like" className="input text-sm" dir="auto" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="col-span-2 block"><span className="label mb-1 block">Who</span>
            <select value={f.assignee_id ?? ""} onChange={(e) => set({ assignee_id: e.target.value })} className="input">{team.map((p) => <option key={p.user_id} value={p.user_id}>{p.user_id === me.id ? `Me (${p.full_name.split(" ")[0]})` : p.full_name}</option>)}</select></label>
          <label className="col-span-2 block"><span className="label mb-1 block">Due</span><input type="datetime-local" value={f.due_at ?? ""} onChange={(e) => set({ due_at: e.target.value })} className="input" /></label>
          <label className="col-span-2 block"><span className="label mb-1 block">Priority</span>
            <select value={f.priority} onChange={(e) => set({ priority: Number(e.target.value) })} className="input">{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{PRIO[p].label}</option>)}</select></label>
          <label className="col-span-2 block"><span className="label mb-1 block">Estimate (hours)</span><input type="number" min={0} step={0.25} value={f.estimate_hours ?? ""} onChange={(e) => set({ estimate_hours: e.target.value === "" ? null : Number(e.target.value) })} className="input" /></label>
        </div>
        <div>
          <span className="label mb-1 block">For a prospect or client</span>
          {f.prospect_id || f.client_id ? (
            <div className="flex items-center gap-2 text-sm"><span className="chip bg-raised py-1">{f.prospect_label ?? f.client_label ?? "Linked"}</span><button type="button" onClick={() => set({ prospect_id: null, client_id: null, prospect_label: null, client_label: null })} className="text-xs text-zinc-500 hover:text-zinc-200">Remove</button></div>
          ) : (
            <div className="relative"><input value={refTerm} onChange={(e) => setRefTerm(e.target.value)} placeholder="Type a company name" className="input text-sm" />
              {refs.length > 0 && <div className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-line bg-raised shadow-xl">{refs.map((r) => (
                <button type="button" key={r.kind + r.id} onClick={() => { set(r.kind === "prospect" ? { prospect_id: r.id, prospect_label: r.label } : { client_id: r.id, client_label: r.label }); setRefTerm(""); setRefs([]); }} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-white/5">{r.label}<span className="text-[11px] text-zinc-500">{r.kind}</span></button>
              ))}</div>}
            </div>
          )}
        </div>
        <div>
          <span className="label mb-1 block">Steps</span>
          <ul className="mb-1.5 space-y-1">{(f.checklist ?? []).map((c, i) => (
            <li key={i} className="flex items-center gap-2"><input value={c.text} onChange={(e) => set({ checklist: f.checklist!.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} className="input flex-1 py-1.5 text-sm" dir="auto" />
              <button type="button" onClick={() => set({ checklist: f.checklist!.filter((_, j) => j !== i) })} className="rounded-full p-1.5 text-zinc-500 hover:text-coral" aria-label="Remove step"><X size={14} /></button></li>
          ))}</ul>
          <input value={step} onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && step.trim()) { e.preventDefault(); set({ checklist: [...(f.checklist ?? []), { text: step.trim(), done: false }] }); setStep(""); } }} placeholder="Add a step and press Enter" className="input py-1.5 text-sm" dir="auto" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block"><span className="label mb-1 block">Labels</span><input value={(f.labels ?? []).join(", ")} onChange={(e) => set({ labels: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} placeholder="outreach, proposal" className="input text-sm" /></label>
          <label className="block"><span className="label mb-1 block">Links (one per line)</span><textarea value={(f.links ?? []).join("\n")} onChange={(e) => set({ links: e.target.value.split(/\n+/) })} rows={1} placeholder="https://" className="input text-sm" /></label>
        </div>
        {me.owner && <label className="flex items-center gap-2 text-xs text-zinc-400"><input type="checkbox" checked={!!f.is_private} onChange={(e) => set({ is_private: e.target.checked })} className="accent-citron" /> Private (only I can see it)</label>}
        {msg && <p className="text-sm text-zinc-400">{msg}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="button" onClick={save} disabled={saving || !f.title.trim()} className="btn-primary">{saving ? <Loader2 size={15} className="animate-spin" /> : <CalendarClock size={15} />} {task ? "Save" : "Add task"}</button>
        </div>
      </div>
    </Dialog>
  );
}
