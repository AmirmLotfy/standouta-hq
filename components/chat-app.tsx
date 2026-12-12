"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Hash, Ticket as TicketIcon, Plus, Send, Loader2, FileText, ListChecks, ArrowLeft, Paperclip, X, MoreHorizontal, Pencil, Trash2, AlertTriangle, CircleDot, Search } from "lucide-react";
import { Avatar } from "@/components/ui";
import { Dialog } from "@/components/doc-editor";
import { chatMessages, sendChat, editChat, deleteChat, aiSummariseChat, chatToTask, findRefs, createTicket, updateTicket, type ChatMsg } from "@/app/team-actions";

export type Ticket = { id: string; number: number; title: string; body: string | null; kind: string; priority: string; status: string; created_by: string | null; creator: string | null; assignee_id: string | null; assignee: string | null; due_at: string | null; prospect_id: string | null; company: string | null; client_id: string | null; client: string | null; created_at: string; updated_at: string; closed_at: string | null };
type Person = { user_id: string; full_name: string; color: string; avatar_v: string | null; role: string };
type Me = { id: string; name: string; lead: boolean; owner: boolean };
type Ref = { kind: "prospect" | "client"; id: string; label: string };

const PRI: Record<string, string> = { urgent: "bg-coral/15 text-coral", high: "bg-citron/15 text-citron", normal: "bg-raised text-zinc-400", low: "bg-raised text-zinc-500" };
const STATUS: Record<string, string> = { open: "Open", in_progress: "In progress", blocked: "Blocked", done: "Done" };
const KIND: Record<string, string> = { request: "Request", question: "Question", problem: "Problem", idea: "Idea" };
const first = (n: string | null | undefined) => (n ?? "").split(" ")[0];
const time = (d: string) => new Date(d).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" });
const dayLabel = (d: string) => {
  const x = new Date(d).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" }), today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  const y = new Date(Date.now() - 864e5).toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
  return x === today ? "Today" : x === y ? "Yesterday" : new Date(d).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "Africa/Cairo" });
};

/** Light formatting: _italic_ system lines, @mentions and links. */
function Body({ text, team }: { text: string; team: Person[] }) {
  if (/^_.*_$/.test(text)) return <span className="italic text-zinc-500">{text.slice(1, -1)}</span>;
  const names = team.map((t) => first(t.full_name)).filter(Boolean);
  const re = new RegExp(`(https?://\\S+|@(?:${[...names, "everyone", "team", "all"].map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b)`, "gi");
  const parts = text.split(re);
  const one = new RegExp(`^${re.source}$`, "i");
  return <>{parts.map((p, i) => /^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noreferrer noopener" className="break-all text-blue hover:underline">{p}</a> : p.startsWith("@") && one.test(p) ? <span key={i} className="rounded bg-citron/15 px-1 text-citron">{p}</span> : <span key={i}>{p}</span>)}</>;
}

export function ChatApp({ me, team, channel, tickets, unread, last, online }: { me: Me; team: Person[]; channel: string; tickets: Ticket[]; unread: { channel: string; n: number; mentions: number }[]; last: { channel: string; body: string; at: string; author: string | null }[]; online: string[] }) {
  const router = useRouter();
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [ref, setRef] = useState<Ref | null>(null);
  const [sending, setSending] = useState(false);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof aiSummariseChat>> | null>(null);
  const [summarising, setSummarising] = useState(false);
  const [newTicket, setNewTicket] = useState(false);
  const [tab, setTab] = useState<"chats" | "tickets">(channel.startsWith("ticket:") ? "tickets" : "chats");
  const [showList, setShowList] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const lastAt = useRef<string | null>(null);
  const others = team.filter((t) => t.user_id !== me.id);
  const unreadOf = (c: string) => unread.find((u) => u.channel === c);
  const ticket = channel.startsWith("ticket:") ? tickets.find((t) => `ticket:${t.id}` === channel) ?? null : null;
  const dmWith = channel.startsWith("dm:") ? team.find((t) => t.user_id === channel.slice(3).split(":").find((u) => u !== me.id)) ?? null : null;
  const title = channel === "general" ? "general" : dmWith ? dmWith.full_name : ticket ? `#${ticket.number} ${ticket.title}` : "Conversation";

  const load = useCallback(async (initial: boolean) => {
    try {
      const rows = await chatMessages(channel, initial ? null : lastAt.current);
      if (initial) setMsgs(rows); else if (rows.length) setMsgs((m) => [...(m ?? []), ...rows.filter((r) => !(m ?? []).some((x) => x.id === r.id))]);
      if (rows.length) lastAt.current = rows[rows.length - 1].created_at;
    } catch (e) { if (initial) setErr(e instanceof Error ? e.message : "Couldn't open this conversation"); }
  }, [channel]);
  useEffect(() => { setMsgs(null); setErr(null); setSummary(null); lastAt.current = null; load(true); setShowList(false); }, [channel, load]);
  useEffect(() => { const t = setInterval(() => document.visibilityState === "visible" && load(false), 4000); return () => clearInterval(t); }, [load]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);

  // @mention suggestions for the word being typed
  const mentionQuery = useMemo(() => { const m = text.match(/(?:^|\s)@([\p{L}]*)$/u); return m ? m[1].toLowerCase() : null; }, [text]);
  const mentionList = mentionQuery === null ? [] : [...others.map((o) => first(o.full_name)), "everyone"].filter((n) => n.toLowerCase().startsWith(mentionQuery)).slice(0, 5);
  const pickMention = (n: string) => { setText((t) => t.replace(/@([\p{L}]*)$/u, `@${n} `)); boxRef.current?.focus(); };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try { await sendChat(channel, body, ref ? { kind: ref.kind, id: ref.id } : null); setText(""); setRef(null); await load(false); }
    catch (e) { alert(e instanceof Error ? e.message : "Couldn't send"); }
    setSending(false);
  };
  const go = (c: string) => router.push(`/chat?c=${encodeURIComponent(c)}`, { scroll: false });

  const grouped = useMemo(() => {
    const out: { day: string; items: ChatMsg[] }[] = [];
    for (const m of msgs ?? []) { const d = dayLabel(m.created_at); if (!out.length || out[out.length - 1].day !== d) out.push({ day: d, items: [] }); out[out.length - 1].items.push(m); }
    return out;
  }, [msgs]);

  const sidebar = (
    <aside className={`card flex min-h-0 flex-col overflow-hidden ${showList ? "" : "hidden"} md:flex`}>
      <div className="flex border-b border-line p-1.5">
        {(["chats", "tickets"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 rounded-full py-1.5 text-xs font-medium ${tab === t ? "bg-mineral text-[#20211f]" : "text-zinc-400"}`}>
            {t === "chats" ? "Chats" : `Tickets${tickets.filter((x) => x.status !== "done").length ? ` · ${tickets.filter((x) => x.status !== "done").length}` : ""}`}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {tab === "chats" ? (
          <>
            <ChannelRow active={channel === "general"} onClick={() => go("general")} icon={<span className="grid h-8 w-8 place-items-center rounded-full bg-raised"><Hash size={15} /></span>} name="general" sub={last.find((l) => l.channel === "general")} unread={unreadOf("general")} />
            <div className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wide text-zinc-600">Direct</div>
            {others.map((o) => {
              const c = `dm:${[me.id, o.user_id].sort().join(":")}`;
              return <ChannelRow key={o.user_id} active={channel === c} onClick={() => go(c)} name={o.full_name} sub={last.find((l) => l.channel === c)} unread={unreadOf(c)}
                icon={<span className="relative"><Avatar name={o.full_name} color={o.color} id={o.user_id} v={o.avatar_v} size={32} />{online.includes(o.user_id) && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-panel bg-emerald-400" title="In HQ now" />}</span>} />;
            })}
          </>
        ) : (
          <>
            <button onClick={() => setNewTicket(true)} className="mb-1.5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-zinc-700 py-2 text-xs text-zinc-300 hover:border-citron hover:text-citron"><Plus size={14} /> New ticket</button>
            {tickets.length === 0 && <p className="px-3 py-6 text-center text-xs text-zinc-500">No tickets. Open one when something needs an owner and a deadline.</p>}
            {tickets.map((t) => {
              const c = `ticket:${t.id}`;
              const late = t.due_at && t.status !== "done" && new Date(t.due_at).getTime() < Date.now();
              return (
                <button key={t.id} onClick={() => go(c)} className={`mb-0.5 block w-full rounded-xl px-3 py-2 text-left ${channel === c ? "bg-white/[.06]" : "hover:bg-white/[.03]"} ${t.status === "done" ? "opacity-50" : ""}`}>
                  <div className="flex items-center gap-1.5"><span className={`chip py-0 text-[10px] ${PRI[t.priority]}`}>{t.priority}</span><span className="text-[11px] text-zinc-500">#{t.number} · {STATUS[t.status]}</span>{unreadOf(c) && <span className="ml-auto h-2 w-2 rounded-full bg-citron" />}</div>
                  <div className="mt-0.5 truncate text-sm" dir="auto">{t.title}</div>
                  <div className={`text-[11px] ${late ? "text-coral" : "text-zinc-500"}`}>{t.assignee ? first(t.assignee) : "Nobody yet"}{t.due_at ? ` · due ${new Date(t.due_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" })}` : ""}</div>
                </button>
              );
            })}
          </>
        )}
      </div>
    </aside>
  );

  return (
    <div className="grid h-[calc(100dvh-9.5rem)] gap-3 md:h-[calc(100dvh-5rem)] md:grid-cols-[280px_minmax(0,1fr)]">
      {sidebar}
      <section className={`card flex min-h-0 flex-col overflow-hidden ${showList ? "hidden md:flex" : ""}`}>
        <header className="flex items-center gap-2 border-b border-line px-3 py-2.5 md:px-4">
          <button onClick={() => setShowList(true)} className="rounded-full p-1.5 text-zinc-400 hover:bg-raised md:hidden" aria-label="Conversations"><ArrowLeft size={17} /></button>
          {dmWith ? <Avatar name={dmWith.full_name} color={dmWith.color} id={dmWith.user_id} v={dmWith.avatar_v} size={28} /> : ticket ? <TicketIcon size={18} className="text-citron" /> : <Hash size={18} className="text-zinc-400" />}
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold" dir="auto">{title}</div>
            <div className="truncate text-[11px] text-zinc-500">{channel === "general" ? "Everyone on the team" : dmWith ? (online.includes(dmWith.user_id) ? "In HQ now" : "Only the two of you") : ticket ? `${KIND[ticket.kind]} from ${first(ticket.creator)}${ticket.company ? ` · ${ticket.company}` : ticket.client ? ` · ${ticket.client}` : ""}` : ""}</div></div>
          <button onClick={async () => { setSummarising(true); setSummary(await aiSummariseChat(channel)); setSummarising(false); }} disabled={summarising} className="btn-soft py-1.5 text-xs" title="Catch up on this conversation">
            {summarising ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} <span className="hidden sm:inline">Catch me up</span>
          </button>
        </header>

        {ticket && <TicketBar t={ticket} me={me} team={team} />}

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 md:px-4">
          {summary && (
            <div className="mb-3 rounded-2xl border border-blue/30 bg-blue/[.05] p-3 text-sm">
              <div className="mb-1 flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wide text-blue">Catch-up</span><button onClick={() => setSummary(null)} className="text-zinc-500 hover:text-zinc-200"><X size={14} /></button></div>
              {"error" in summary ? <p className="text-zinc-400">{summary.error}</p> : summary.summary && <>
                <p className="text-zinc-200">{summary.summary.summary}</p>
                {summary.summary.decisions.length > 0 && <><div className="mt-2 text-xs text-zinc-500">Decided</div><ul className="list-disc pl-5">{summary.summary.decisions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
                {summary.summary.open_questions.length > 0 && <><div className="mt-2 text-xs text-zinc-500">Still open</div><ul className="list-disc pl-5">{summary.summary.open_questions.map((d, i) => <li key={i}>{d}</li>)}</ul></>}
                {summary.summary.action_items.length > 0 && <><div className="mt-2 text-xs text-zinc-500">To do</div><ul className="list-disc pl-5">{summary.summary.action_items.map((d, i) => <li key={i}><b className="font-medium">{d.who}:</b> {d.what}</li>)}</ul></>}
              </>}
            </div>
          )}
          {ticket?.body && <div className="mb-3 rounded-2xl border border-line p-3 text-sm text-zinc-300" dir="auto"><div className="mb-1 text-[11px] text-zinc-500">{first(ticket.creator)} opened this ticket</div><p className="whitespace-pre-line">{ticket.body}</p></div>}
          {err ? <p className="py-10 text-center text-sm text-coral">{err}</p> : msgs === null ? <div className="grid h-full place-items-center"><Loader2 className="animate-spin text-zinc-600" /></div> : msgs.length === 0 ? (
            <p className="py-10 text-center text-sm text-zinc-500">{dmWith ? `This is the start of your messages with ${first(dmWith.full_name)}.` : ticket ? "Discuss this ticket here. Everyone on it gets a notification." : "Say hello to the team. Mention someone with @ to notify them."}</p>
          ) : grouped.map((g) => (
            <div key={g.day}>
              <div className="my-3 flex items-center gap-3 text-[11px] text-zinc-600"><span className="h-px flex-1 bg-line" />{g.day}<span className="h-px flex-1 bg-line" /></div>
              {g.items.map((m, i) => {
                const prev = g.items[i - 1];
                const compact = prev && prev.author_id === m.author_id && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 6e4;
                return <Message key={m.id} m={m} compact={!!compact} me={me} team={team} onChanged={() => load(true)} />;
              })}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <div className="relative border-t border-line p-2.5 md:p-3">
          {mentionList.length > 0 && (
            <div className="absolute bottom-full left-3 mb-1 overflow-hidden rounded-xl border border-line bg-raised shadow-xl">
              {mentionList.map((n) => <button key={n} onMouseDown={(e) => { e.preventDefault(); pickMention(n); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-white/5">@{n}</button>)}
            </div>
          )}
          {ref && <div className="mb-1.5 flex items-center gap-1.5 text-xs"><span className="chip bg-raised py-0.5 text-zinc-300"><Paperclip size={11} /> {ref.label}</span><button onClick={() => setRef(null)} className="text-zinc-500 hover:text-zinc-200"><X size={13} /></button></div>}
          <div className="flex items-end gap-2">
            <RefPicker onPick={setRef} />
            <textarea ref={boxRef} value={text} onChange={(e) => setText(e.target.value)} rows={1} dir="auto"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !mentionList.length) { e.preventDefault(); send(); } if (e.key === "Tab" && mentionList.length) { e.preventDefault(); pickMention(mentionList[0]); } }}
              placeholder={dmWith ? `Message ${first(dmWith.full_name)}` : ticket ? "Reply on this ticket" : "Message #general"} className="input max-h-40 min-h-[42px] flex-1 resize-none py-2.5 text-sm" />
            <button onClick={send} disabled={!text.trim() || sending} className="btn-primary h-[42px] px-3.5" aria-label="Send">{sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
          </div>
        </div>
      </section>
      {newTicket && <TicketForm team={team} me={me} onClose={() => setNewTicket(false)} onSaved={(id) => { setNewTicket(false); router.push(`/chat?c=ticket:${id}`); router.refresh(); }} />}
    </div>
  );
}

function ChannelRow({ active, onClick, icon, name, sub, unread }: { active: boolean; onClick: () => void; icon: React.ReactNode; name: string; sub?: { body: string; author: string | null }; unread?: { n: number; mentions: number } }) {
  return (
    <button onClick={onClick} className={`mb-0.5 flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left ${active ? "bg-white/[.06]" : "hover:bg-white/[.03]"}`}>
      {icon}
      <div className="min-w-0 flex-1"><div className={`truncate text-sm ${unread ? "font-semibold" : ""}`}>{name}</div>{sub && <div className="truncate text-[11px] text-zinc-500" dir="auto">{sub.author ? `${first(sub.author)}: ` : ""}{sub.body.replace(/^_|_$/g, "")}</div>}</div>
      {unread && <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[10px] font-semibold ${unread.mentions ? "bg-coral text-[#20211f]" : "bg-citron text-[#20211f]"}`}>{unread.n}</span>}
    </button>
  );
}

function Message({ m, compact, me, team, onChanged }: { m: ChatMsg; compact: boolean; me: Me; team: Person[]; onChanged: () => void }) {
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(m.body);
  const [, start] = useTransition();
  const mine = m.author_id === me.id;
  const mentioned = m.mentions?.includes(me.id) && !mine;
  return (
    <div className={`group relative flex gap-2.5 rounded-xl px-1.5 ${compact ? "py-0.5" : "mt-2 py-1"} ${mentioned ? "bg-citron/[.05]" : "hover:bg-white/[.02]"}`}>
      <div className="w-8 shrink-0">{!compact && <Avatar name={m.author ?? "?"} color={m.color} id={m.author_id} v={m.avatar_v} size={32} />}</div>
      <div className="min-w-0 flex-1">
        {!compact && <div className="text-xs"><span className="font-medium text-zinc-200">{m.author ?? "Someone"}</span> <span className="text-zinc-600">{time(m.created_at)}</span></div>}
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); start(async () => { await editChat(m.id, val); setEditing(false); onChanged(); }); }} className="flex gap-2"><input value={val} onChange={(e) => setVal(e.target.value)} className="input flex-1 py-1 text-sm" autoFocus /><button className="btn-soft py-1 text-xs">Save</button></form>
        ) : <p className="whitespace-pre-line break-words text-sm leading-6 text-zinc-200" dir="auto"><Body text={m.body} team={team} />{m.edited_at && <span className="ml-1 text-[10px] text-zinc-600">(edited)</span>}</p>}
        {m.ref_kind && m.ref_id && (
          <Link href={m.ref_kind === "prospect" ? `/prospects/${m.ref_id}` : m.ref_kind === "client" ? `/clients/${m.ref_id}` : `/tasks?open=${m.ref_id}`} className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1 text-xs text-zinc-300 hover:border-zinc-500">
            {m.ref_kind === "task" ? <ListChecks size={12} /> : <Paperclip size={12} />}{m.ref_label ?? m.ref_kind}
          </Link>
        )}
      </div>
      {(mine || me.lead) && !editing && (
        <div className="absolute right-1 top-0.5 opacity-0 transition group-hover:opacity-100">
          <button onClick={() => setMenu(!menu)} className="rounded-full bg-raised p-1 text-zinc-400 hover:text-zinc-100" aria-label="More"><MoreHorizontal size={14} /></button>
          {menu && (
            <div className="absolute right-0 z-10 mt-1 w-40 overflow-hidden rounded-xl border border-line bg-raised text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
              {me.lead && <button onClick={() => { setMenu(false); start(async () => { try { await chatToTask(m.id); onChanged(); } catch (e) { alert(e instanceof Error ? e.message : "Couldn't"); } }); }} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-white/5"><ListChecks size={14} /> Make it a task</button>}
              {mine && <button onClick={() => { setMenu(false); setEditing(true); }} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-white/5"><Pencil size={14} /> Edit</button>}
              {(mine || me.owner) && <button onClick={() => { setMenu(false); if (confirm("Delete this message?")) start(async () => { await deleteChat(m.id); onChanged(); }); }} className="flex w-full items-center gap-2 px-3 py-2 text-coral hover:bg-white/5"><Trash2 size={14} /> Delete</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RefPicker({ onPick }: { onPick: (r: Ref) => void }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<Ref[]>([]);
  useEffect(() => { if (term.trim().length < 2) { setRows([]); return; } const h = setTimeout(() => findRefs(term).then(setRows), 250); return () => clearTimeout(h); }, [term]);
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className="grid h-[42px] w-[42px] place-items-center rounded-full border border-line text-zinc-400 hover:text-zinc-100" title="Attach a prospect or client" aria-label="Attach a prospect or client"><Paperclip size={16} /></button>
      {open && (
        <div className="absolute bottom-full left-0 z-10 mb-2 w-64 rounded-xl border border-line bg-raised p-2 shadow-xl">
          <div className="relative"><Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" /><input autoFocus value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Prospect or client name" className="input py-1.5 pl-8 text-sm" /></div>
          <div className="mt-1">{rows.map((r) => <button key={r.kind + r.id} onClick={() => { onPick(r); setOpen(false); setTerm(""); }} className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5"><span className="truncate">{r.label}</span><span className="text-[10px] text-zinc-500">{r.kind}</span></button>)}</div>
        </div>
      )}
    </div>
  );
}

function TicketBar({ t, me, team }: { t: Ticket; me: Me; team: Person[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const can = me.lead || t.created_by === me.id || t.assignee_id === me.id;
  const up = (p: Parameters<typeof updateTicket>[1]) => start(async () => { try { await updateTicket(t.id, p); router.refresh(); } catch (e) { alert(e instanceof Error ? e.message : "Couldn't update"); } });
  const late = t.due_at && t.status !== "done" && new Date(t.due_at).getTime() < Date.now();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-white/[.015] px-3 py-2 text-xs md:px-4">
      <select disabled={!can || busy} value={t.status} onChange={(e) => up({ status: e.target.value })} className="rounded-full border border-line bg-transparent px-2.5 py-1">{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <select disabled={!can || busy} value={t.priority} onChange={(e) => up({ priority: e.target.value })} className={`rounded-full border-0 px-2.5 py-1 ${PRI[t.priority]}`}>{["urgent", "high", "normal", "low"].map((p) => <option key={p} value={p}>{p}</option>)}</select>
      <select disabled={!can || busy || (!me.lead && !!t.assignee_id && t.assignee_id !== me.id)} value={t.assignee_id ?? ""} onChange={(e) => up({ assignee_id: e.target.value || null })} className="rounded-full border border-line bg-transparent px-2.5 py-1">
        <option value="">Nobody yet</option>{team.map((p) => <option key={p.user_id} value={p.user_id}>{p.user_id === me.id ? "Me" : p.full_name}</option>)}
      </select>
      <label className={`flex items-center gap-1 ${late ? "text-coral" : "text-zinc-400"}`}>{late ? <AlertTriangle size={12} /> : <CircleDot size={12} />} Due
        <input type="datetime-local" disabled={!can || busy} defaultValue={t.due_at ? new Date(new Date(t.due_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ""} onBlur={(e) => e.target.value !== (t.due_at ?? "") && up({ due_at: e.target.value ? new Date(e.target.value).toISOString() : null })} className="rounded-full border border-line bg-transparent px-2 py-0.5" /></label>
      {t.prospect_id && <Link href={`/prospects/${t.prospect_id}`} className="text-citron hover:underline">{t.company}</Link>}
      {t.client_id && <Link href={`/clients/${t.client_id}`} className="text-citron hover:underline">{t.client}</Link>}
      {busy && <Loader2 size={13} className="animate-spin text-zinc-500" />}
    </div>
  );
}

function TicketForm({ team, me, onClose, onSaved }: { team: Person[]; me: Me; onClose: () => void; onSaved: (id: string) => void }) {
  const lead = team.find((p) => p.role === "manager") ?? team.find((p) => p.role === "owner");
  const [f, setF] = useState({ title: "", body: "", kind: "request", priority: "normal", assignee_id: me.lead ? "" : lead?.user_id ?? "", due_at: "" });
  const [ref, setRef] = useState<Ref | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  return (
    <Dialog title="New ticket" onClose={onClose}>
      <div className="space-y-3">
        <input autoFocus value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="What do you need?" className="input" dir="auto" />
        <textarea value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={3} placeholder="Details, links, what you've tried" className="input text-sm" dir="auto" />
        <div className="flex flex-wrap gap-1">{Object.entries(KIND).map(([k, v]) => <button key={k} type="button" onClick={() => setF({ ...f, kind: k })} className={`chip py-1 ${f.kind === k ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{v}</button>)}</div>
        <div className="flex flex-wrap gap-1">{["urgent", "high", "normal", "low"].map((p) => <button key={p} type="button" onClick={() => setF({ ...f, priority: p })} className={`chip py-1 capitalize ${f.priority === p ? PRI[p] + " ring-1 ring-current" : "border border-zinc-700 text-zinc-500"}`}>{p}</button>)}</div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block"><span className="label mb-1 block">For</span><select value={f.assignee_id} onChange={(e) => setF({ ...f, assignee_id: e.target.value })} className="input"><option value="">Amir or Nouran decide</option>{team.filter((p) => p.user_id !== me.id).map((p) => <option key={p.user_id} value={p.user_id}>{p.full_name}</option>)}</select></label>
          <label className="block"><span className="label mb-1 block">Needed by</span><input type="datetime-local" value={f.due_at} onChange={(e) => setF({ ...f, due_at: e.target.value })} className="input" /></label>
        </div>
        <div className="flex items-center gap-2 text-sm"><span className="label">About</span>{ref ? <><span className="chip bg-raised py-0.5">{ref.label}</span><button onClick={() => setRef(null)} className="text-zinc-500"><X size={13} /></button></> : <RefPicker onPick={setRef} />}</div>
        {err && <p className="text-sm text-coral">{err}</p>}
        <div className="flex justify-end gap-2"><button onClick={onClose} className="btn-ghost">Cancel</button>
          <button disabled={busy || !f.title.trim()} onClick={() => start(async () => { try { onSaved(await createTicket({ ...f, due_at: f.due_at ? new Date(f.due_at).toISOString() : null, prospect_id: ref?.kind === "prospect" ? ref.id : null, client_id: ref?.kind === "client" ? ref.id : null })); } catch (e) { setErr(e instanceof Error ? e.message : "Couldn't open it"); } })} className="btn-primary">{busy ? <Loader2 size={15} className="animate-spin" /> : <TicketIcon size={15} />} Open ticket</button></div>
      </div>
    </Dialog>
  );
}
