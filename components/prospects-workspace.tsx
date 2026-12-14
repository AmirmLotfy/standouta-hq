"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search, Plus, Table2, Columns3, LayoutGrid, SlidersHorizontal, X, Star, Mail, Phone, MessageCircle, StickyNote,
  ArrowUpDown, ArrowUp, ArrowDown, ExternalLink, Check, Download, Bookmark, Trash2, CalendarClock, UserRound, Tag, Shuffle, Loader2, ArrowRight, PenLine, Settings2,
} from "lucide-react";
import { Dialog } from "@/components/doc-editor";
import { STAGES, SERVICES, stageOf, invalidReasonLabel, type Stage } from "@/lib/types";
import { StageBadge, Avatar, Bar } from "@/components/ui";
import { Notes } from "@/components/notes";
import { InvalidReasonChoice } from "@/components/prospect-actions";
import { bulkProspects, setStage, setNextAction, saveView, deleteView, listNotes, smartAssign, type Note } from "@/app/actions";

export type Row = {
  id: string; company: string; domain: string | null; website: string | null; city: string | null; country: string | null; industry: string | null;
  stage: Stage; invalid_reason: string | null; is_hero: boolean; owner_id: string | null; fit_class: number | null; do_not_contact: string | null; source: string; tags: string[];
  services: string[]; has_whatsapp: boolean; n_emails: number; n_phones: number; next_action_at: string | null; last_contacted_at: string | null;
  last_reply_at: string | null; deal_value: number | null; currency: string; created_at: string; updated_at: string; n_notes: number; last_note: string | null; researched: boolean;
};
export type View = { id: string; name: string; query: string; shared: boolean; mine: boolean };
type Member = { id: string; name: string; color: string; role: string };

// ---------- filter state, kept in the address bar so any view can be shared or saved ----------
type F = {
  q: string; scope: string; view: "table" | "board" | "cards"; sort: string; dir: "asc" | "desc";
  stage: string[]; owner: string[]; city: string[]; industry: string[]; source: string[]; service: string[]; tag: string[];
  fit: number; contact: string[]; next: string; touched: string; dnc: boolean;
};
const LISTS = ["stage", "owner", "city", "industry", "source", "service", "tag", "contact"] as const;
const EMPTY: F = { q: "", scope: "all", view: "table", sort: "updated", dir: "desc", stage: [], owner: [], city: [], industry: [], source: [], service: [], tag: [], fit: 0, contact: [], next: "", touched: "", dnc: false };
function parse(sp: URLSearchParams, defaultView: F["view"] = "table"): F {
  const f: F = { ...EMPTY, ...Object.fromEntries(LISTS.map((k) => [k, []])) } as F;
  f.q = sp.get("q") ?? ""; f.scope = sp.get("scope") ?? "all";
  const v = sp.get("view"); f.view = v === "board" || v === "cards" || v === "table" ? v : defaultView;
  f.sort = sp.get("sort") ?? "updated"; f.dir = sp.get("dir") === "asc" ? "asc" : "desc";
  for (const k of LISTS) f[k] = (sp.get(k) ?? "").split(",").filter(Boolean);
  f.fit = Number(sp.get("fit") ?? 0) || 0; f.next = sp.get("next") ?? ""; f.touched = sp.get("touched") ?? ""; f.dnc = sp.get("dnc") === "1";
  return f;
}
function serialize(f: F, defaultView: F["view"] = "table") {
  const u = new URLSearchParams();
  if (f.q) u.set("q", f.q); if (f.scope !== "all") u.set("scope", f.scope); if (f.view !== defaultView) u.set("view", f.view);
  if (f.sort !== "updated") u.set("sort", f.sort); if (f.dir !== "desc") u.set("dir", f.dir);
  for (const k of LISTS) if (f[k].length) u.set(k, f[k].join(","));
  if (f.fit) u.set("fit", String(f.fit)); if (f.next) u.set("next", f.next); if (f.touched) u.set("touched", f.touched); if (f.dnc) u.set("dnc", "1");
  return u.toString();
}

const DAY = 864e5;
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const short = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "");
const rel = (d: string | null) => {
  if (!d) return "";
  const days = Math.round((new Date(d).getTime() - Date.now()) / DAY);
  if (days === 0) return "today"; if (days === 1) return "tomorrow"; if (days === -1) return "yesterday";
  return days > 0 ? `in ${days}d` : `${-days}d ago`;
};
const label = (s: string) => s.replace(/[-_]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const SCOPES: [string, string][] = [["all", "All"], ["todo", "To contact"], ["mine", "Mine"], ["pool", "Not assigned"], ["due", "Follow up due"], ["replied", "Replied"], ["hero", "Hero five"]];
/** Stages where the work with a company is over. People can hide them from the list in Settings. */
const FINISHED: Stage[] = ["lost", "invalid", "no_need"];
/** Whether a row belongs in one of the quick lists above the table. */
function inScope(r: Row, scope: string, meId: string, today: number) {
  switch (scope) {
    case "todo": return r.owner_id === meId && (r.stage === "new" || r.stage === "researched") && !r.do_not_contact;
    case "mine": return r.owner_id === meId;
    case "pool": return !r.owner_id;
    case "hero": return r.is_hero;
    case "replied": return r.stage === "replied";
    case "due": return !!r.next_action_at && new Date(r.next_action_at).getTime() < today + DAY;
    default: return true;
  }
}
export type ListPrefs = { list_view: "table" | "board" | "cards"; hide_finished: boolean };
export type Progress = { contacted: number; target: number; left: number; next: { id: string; company: string } | null };
const SORTS: [string, string][] = [["updated", "Last updated"], ["company", "Company"], ["fit", "Fit"], ["next", "Next action"], ["contacted", "Last contacted"], ["stage", "Stage"], ["created", "Date added"], ["notes", "Notes"]];

export function ProspectsWorkspace({ rows: initial, team, views: initialViews, me, prefs, progress }: { rows: Row[]; team: Member[]; views: View[]; me: { id: string; lead: boolean }; prefs: ListPrefs; progress: Progress | null }) {
  const router = useRouter();
  const sp = useSearchParams();
  const dv = prefs.list_view;
  const [f, setF] = useState<F>(() => parse(new URLSearchParams(sp.toString()), dv));
  const [showFinished, setShowFinished] = useState(!prefs.hide_finished);
  const [rows, setRows] = useState(initial);
  const [views, setViews] = useState(initialViews);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [peek, setPeek] = useState<string | null>(null);
  const [panel, setPanel] = useState(false);
  const [limit, setLimit] = useState(100);
  const [msg, setMsg] = useState<string | null>(null);
  const [assign, setAssign] = useState(false);
  const [askInvalid, setAskInvalid] = useState<{ ids: string[]; bulk: boolean } | null>(null); // Invalid always asks which kind
  const [p, start] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const byId = useMemo(() => Object.fromEntries(team.map((t) => [t.id, t])), [team]);

  useEffect(() => setRows(initial), [initial]);
  // Keep the address bar in step with the filters, without reloading the page.
  useEffect(() => {
    const qs = serialize(f, dv);
    window.history.replaceState(null, "", qs ? `/prospects?${qs}` : "/prospects");
    setLimit(100);
  }, [f, dv]);
  // "/" jumps to search, Escape closes panels.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/input|textarea|select/i.test(t.tagName)) { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "Escape") { setPeek(null); setPanel(false); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const set = <K extends keyof F>(k: K, v: F[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggle = (k: (typeof LISTS)[number], v: string) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  const facets = useMemo(() => {
    const count = (get: (r: Row) => (string | null)[]) => {
      const m = new Map<string, number>();
      for (const r of rows) for (const v of get(r)) if (v) m.set(v, (m.get(v) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    return { city: count((r) => [r.city]), industry: count((r) => [r.industry]), source: count((r) => [r.source]), tag: count((r) => r.tags ?? []), service: count((r) => r.services ?? []) };
  }, [rows]);

  // Finished companies stay hidden only while nobody asks for those stages.
  const hidingFinished = !showFinished && !f.stage.some((x) => FINISHED.includes(x as Stage));
  const scopeCounts = useMemo(() => {
    const today = startOfToday();
    return Object.fromEntries(SCOPES.map(([k]) => [k, rows.filter((r) => inScope(r, k, me.id, today) && !(hidingFinished && FINISHED.includes(r.stage)) && (f.dnc || !r.do_not_contact)).length]));
  }, [rows, me.id, hidingFinished, f.dnc]);
  const filtered = useMemo(() => {
    const today = startOfToday();
    const needle = f.q.trim().toLowerCase();
    const out = rows.filter((r) => {
      if (needle && ![r.company, r.domain, r.city, r.industry, r.last_note, ...(r.tags ?? [])].some((v) => v?.toLowerCase().includes(needle))) return false;
      if (!inScope(r, f.scope, me.id, today)) return false;
      if (f.stage.length && !f.stage.includes(r.stage)) return false;
      if (hidingFinished && FINISHED.includes(r.stage)) return false;
      if (f.owner.length && !f.owner.includes(r.owner_id ?? "none")) return false;
      if (f.city.length && !f.city.includes(r.city ?? "")) return false;
      if (f.industry.length && !f.industry.includes(r.industry ?? "")) return false;
      if (f.source.length && !f.source.includes(r.source)) return false;
      if (f.tag.length && !f.tag.some((t) => r.tags?.includes(t))) return false;
      if (f.service.length && !f.service.some((s) => r.services?.includes(s))) return false;
      if (f.fit && (r.fit_class ?? 0) < f.fit) return false;
      if (f.contact.includes("email") && !r.n_emails) return false;
      if (f.contact.includes("phone") && !r.n_phones) return false;
      if (f.contact.includes("whatsapp") && !r.has_whatsapp) return false;
      if (f.contact.includes("none") && (r.n_emails || r.n_phones || r.has_whatsapp)) return false;
      if (!f.dnc && r.do_not_contact) return false;
      const na = r.next_action_at ? new Date(r.next_action_at).getTime() : null;
      if (f.next === "overdue" && !(na && na < today)) return false;
      if (f.next === "today" && !(na && na >= today && na < today + DAY)) return false;
      if (f.next === "week" && !(na && na >= today && na < today + 7 * DAY)) return false;
      if (f.next === "none" && na) return false;
      const lc = r.last_contacted_at ? new Date(r.last_contacted_at).getTime() : null;
      if (f.touched === "never" && lc) return false;
      if (f.touched === "7" && !(lc && lc < Date.now() - 7 * DAY)) return false;
      if (f.touched === "30" && !(lc && lc < Date.now() - 30 * DAY)) return false;
      return true;
    });
    const order = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));
    const val = (r: Row): string | number => {
      switch (f.sort) {
        case "company": return r.company.toLowerCase();
        case "fit": return r.fit_class ?? 0;
        case "next": return r.next_action_at ? new Date(r.next_action_at).getTime() : f.dir === "asc" ? Infinity : -Infinity;
        case "contacted": return r.last_contacted_at ? new Date(r.last_contacted_at).getTime() : 0;
        case "stage": return order[r.stage] ?? 0;
        case "created": return new Date(r.created_at).getTime();
        case "notes": return r.n_notes;
        default: return new Date(r.updated_at).getTime();
      }
    };
    out.sort((a, b) => { const x = val(a), y = val(b); const c = x < y ? -1 : x > y ? 1 : 0; return f.dir === "asc" ? c : -c; });
    return out;
  }, [rows, f, me.id, hidingFinished]);
  const hiddenFinished = useMemo(() => (hidingFinished ? rows.filter((r) => FINISHED.includes(r.stage) && (!f.scope || inScope(r, f.scope, me.id, startOfToday()))).length : 0), [rows, hidingFinished, f.scope, me.id]);

  const activeChips = useMemo(() => {
    const c: { k: string; label: string; clear: () => void }[] = [];
    for (const k of LISTS) for (const v of f[k]) c.push({ k: k + v, label: `${label(k)}: ${k === "owner" ? (v === "none" ? "Unclaimed" : byId[v]?.name.split(" ")[0] ?? v) : k === "stage" ? stageOf(v as Stage).label : k === "contact" ? ({ email: "Has email", phone: "Has phone", whatsapp: "Has WhatsApp", none: "No contact info" } as Record<string, string>)[v] : label(v)}`, clear: () => toggle(k, v) });
    if (f.fit) c.push({ k: "fit", label: `Fit: ${f.fit}+ stars`, clear: () => set("fit", 0) });
    if (f.next) c.push({ k: "next", label: `Next action: ${({ overdue: "Overdue", today: "Today", week: "This week", none: "Not set" } as Record<string, string>)[f.next]}`, clear: () => set("next", "") });
    if (f.touched) c.push({ k: "touched", label: `Contacted: ${({ never: "Never", "7": "Over 7 days ago", "30": "Over 30 days ago" } as Record<string, string>)[f.touched]}`, clear: () => set("touched", "") });
    if (f.dnc) c.push({ k: "dnc", label: "Showing do-not-contact", clear: () => set("dnc", false) });
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f, byId]);

  const patchRows = (ids: string[], patch: Partial<Row>) => setRows((rs) => rs.map((r) => (ids.includes(r.id) ? { ...r, ...patch } : r)));
  const bulk = (change: Parameters<typeof bulkProspects>[1], patch: Partial<Row>) => {
    const ids = [...selected];
    start(async () => {
      const r = await bulkProspects(ids, change);
      if (!r.ok) return setMsg(r.error);
      patchRows(ids, patch); setSelected(new Set()); setMsg(`Updated ${r.data} of ${ids.length}.`); router.refresh();
    });
  };
  const applyStage = useCallback((id: string, stage: Stage, reason?: string) => {
    const cur = rows.find((r) => r.id === id);
    if (!cur) return;
    const prev = { stage: cur.stage, invalid_reason: cur.invalid_reason };
    patchRows([id], { stage, invalid_reason: stage === "invalid" ? reason ?? null : null });
    start(async () => { const r = await setStage(id, stage, reason); if (!r.ok) { patchRows([id], prev); setMsg(r.error); } });
  }, [rows]);
  const moveStage = useCallback((id: string, stage: Stage) => {
    const prev = rows.find((r) => r.id === id)?.stage;
    if (!prev) return;
    if (stage === "invalid") return setAskInvalid({ ids: [id], bulk: false }); // also the way to change which kind of invalid it is
    if (prev === stage) return;
    applyStage(id, stage, stage === "lost" ? prompt("Why was it lost? (optional)") ?? undefined : undefined);
  }, [rows, applyStage]);

  const exportCsv = () => {
    const list = selected.size ? filtered.filter((r) => selected.has(r.id)) : filtered;
    const cols: (keyof Row)[] = ["company", "domain", "city", "industry", "stage", "fit_class", "source", "next_action_at", "last_contacted_at", "n_notes"];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [["company", "website", "city", "industry", "stage", "fit", "source", "next action", "last contacted", "notes", "owner"].join(","),
      ...list.map((r) => [...cols.map((c) => esc(r[c])), esc(r.owner_id ? byId[r.owner_id]?.name : "")].join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" }));
    a.download = `standouta-prospects-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };

  const shown = filtered.slice(0, limit);
  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.id));
  const peekRow = peek ? rows.find((r) => r.id === peek) ?? null : null;

  return (
    <div className="relative">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="h1">Prospects</h1>
          <p className="muted mt-1">{filtered.length === rows.length ? `${rows.length} companies` : `${filtered.length} of ${rows.length} companies`}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-line p-1" role="tablist" aria-label="View">
            {([["table", "Table", Table2], ["board", "Board", Columns3], ["cards", "Cards", LayoutGrid]] as const).map(([v, l, I]) => (
              <button key={v} role="tab" aria-selected={f.view === v} onClick={() => set("view", v)}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${f.view === v ? "bg-mineral text-[#20211f]" : "text-zinc-400 hover:text-mineral"}`}>
                <I size={15} /> <span className="hidden sm:inline">{l}</span>
              </button>
            ))}
          </div>
          {me.lead && <button onClick={() => setAssign(true)} className="btn-ghost"><Shuffle size={15} /> Smart assign</button>}
          <Link href="/prospects/new" className="btn-primary"><Plus size={16} /> Add prospect</Link>
        </div>
      </div>

      {progress && (progress.target > 0 || progress.left > 0) && (
        <div className="card mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 p-3.5 md:p-4">
          {progress.target > 0 && (
            <div className="min-w-[180px] flex-1">
              <div className="mb-1.5 flex items-baseline justify-between text-sm"><span className="text-zinc-300">Contacted this month</span><span className="tabular-nums text-zinc-400"><span className="font-semibold text-mineral">{progress.contacted}</span> of {progress.target}</span></div>
              <Bar value={progress.contacted} max={progress.target} />
            </div>
          )}
          <button onClick={() => setF((x) => ({ ...EMPTY, view: x.view, scope: "todo", sort: "fit", dir: "desc" }))} className="text-left text-sm text-zinc-300 hover:text-mineral">
            <span className="font-semibold tabular-nums text-mineral">{progress.left}</span> in your list to contact
          </button>
          {progress.next ? (
            <Link href={`/prospects/${progress.next.id}`} className="btn-primary min-w-0 max-w-full"><PenLine size={15} className="shrink-0" /> <span className="truncate" dir="auto">Start with {progress.next.company}</span> <ArrowRight size={15} className="shrink-0" /></Link>
          ) : <span className="text-sm text-zinc-500">{me.lead ? "Nothing left to contact in your list." : "Nothing left to contact. Ask Nouran for more."}</span>}
        </div>
      )}

      {/* Scopes + saved views */}
      <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1">
        {SCOPES.filter(([v]) => (me.lead || !["mine", "pool"].includes(v)) && (v !== "todo" || progress)).map(([v, l]) => (
          <button key={v} onClick={() => set("scope", v)} className={`chip shrink-0 py-1.5 ${f.scope === v ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>
            {v === "hero" && <Star size={12} />}{l}<span className={`tabular-nums ${f.scope === v ? "text-[#20211f]/60" : "text-zinc-600"}`}>{scopeCounts[v] ?? 0}</span>
          </button>
        ))}
        {views.length > 0 && <span className="mx-1 h-5 w-px shrink-0 bg-line" />}
        {views.map((v) => (
          <span key={v.id} className="group inline-flex shrink-0 items-center">
            <button onClick={() => setF(parse(new URLSearchParams(v.query), dv))} className="chip border border-blue/40 py-1.5 text-blue hover:border-blue"><Bookmark size={12} /> {v.name}</button>
            {v.mine && <button title="Delete view" className="ml-0.5 hidden rounded-full p-1 text-zinc-500 hover:text-coral group-hover:inline" onClick={() => { deleteView(v.id); setViews((x) => x.filter((y) => y.id !== v.id)); }}><X size={12} /></button>}
          </span>
        ))}
      </div>

      {/* Search, filters, sort */}
      <div className="card mb-3 flex flex-wrap items-center gap-2 p-2.5">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input ref={searchRef} value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="Search companies, sites, cities, notes or tags" className="input rounded-full pl-10 pr-10" />
          <kbd className="pointer-events-none absolute right-3.5 top-1/2 hidden -translate-y-1/2 rounded border border-zinc-700 px-1.5 text-[10px] text-zinc-500 md:block">/</kbd>
        </label>
        <button onClick={() => setPanel((x) => !x)} className={`btn-ghost ${panel || activeChips.length ? "border-citron/60 text-citron" : ""}`}>
          <SlidersHorizontal size={15} /> Filters{activeChips.length ? ` · ${activeChips.length}` : ""}
        </button>
        <div className="flex items-center gap-1">
          <select value={f.sort} onChange={(e) => set("sort", e.target.value)} className="input w-auto rounded-full" aria-label="Sort by">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <button className="btn-ghost px-2.5" title={f.dir === "asc" ? "Ascending" : "Descending"} onClick={() => set("dir", f.dir === "asc" ? "desc" : "asc")}>{f.dir === "asc" ? <ArrowUp size={15} /> : <ArrowDown size={15} />}</button>
        </div>
      </div>

      {panel && (
        <FilterPanel f={f} team={team} facets={facets} toggle={toggle} set={set} onClose={() => setPanel(false)} />
      )}

      {activeChips.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {activeChips.map((c) => (
            <button key={c.k} onClick={c.clear} className="chip border border-zinc-700 py-1 text-zinc-300 hover:border-coral/60 hover:text-coral">{c.label} <X size={12} /></button>
          ))}
          <button onClick={() => setF((x) => ({ ...EMPTY, view: x.view, sort: x.sort, dir: x.dir }))} className="px-2 text-xs text-zinc-500 hover:text-mineral">Clear all</button>
          <button onClick={() => {
            const name = prompt("Name this view, so you can open it again in one tap:");
            if (!name) return;
            const shared = me.lead ? confirm("Share this view with the whole team?") : false;
            start(async () => { const r = await saveView(name, serialize(f), shared); if (r.ok) setViews((v) => [...v, r.data]); else setMsg(r.error); });
          }} className="chip border border-blue/40 py-1 text-blue"><Bookmark size={12} /> Save view</button>
        </div>
      )}

      {hiddenFinished > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          {hiddenFinished} finished {hiddenFinished === 1 ? "company is" : "companies are"} hidden (Lost, Invalid, No need).
          <button onClick={() => setShowFinished(true)} className="text-zinc-300 underline-offset-2 hover:text-mineral hover:underline">Show them</button>
          <Link href="/settings#list" className="inline-flex items-center gap-1 hover:text-mineral"><Settings2 size={12} /> Change in Settings</Link>
        </p>
      )}
      {msg && <p className="mb-3 flex items-center gap-2 text-sm text-zinc-300"><Check size={15} className="text-citron" /> {msg} <button className="text-zinc-500" onClick={() => setMsg(null)}><X size={13} /></button></p>}

      {/* Bulk bar */}
      {selected.size > 0 && (
        <div className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-full border border-citron/40 bg-panel/95 px-3 py-2 backdrop-blur">
          <span className="px-1 text-sm">{selected.size} selected</span>
          <select defaultValue="" disabled={p} onChange={(e) => { const v = e.target.value as Stage | ""; e.target.value = ""; if (v === "invalid") setAskInvalid({ ids: [...selected], bulk: true }); else if (v) bulk({ stage: v }, { stage: v, invalid_reason: null }); }} className="input w-auto rounded-full py-1.5 text-sm">
            <option value="">Move to stage</option>{STAGES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          {me.lead ? (
            <select defaultValue="" disabled={p} onChange={(e) => { const v = e.target.value; if (v) bulk({ owner: v === "none" ? null : v }, { owner_id: v === "none" ? null : v }); e.target.value = ""; }} className="input w-auto rounded-full py-1.5 text-sm">
              <option value="">Give to</option>{team.filter((t) => t.role !== "owner").map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}<option value="none">Nobody (back to the pool)</option>
            </select>
          ) : null}
          {me.lead && <button className="btn-ghost py-1.5 text-sm" onClick={() => setAssign(true)}><Shuffle size={14} /> Smart assign</button>}
          <button className="btn-ghost py-1.5 text-sm" disabled={p} onClick={() => { const t = prompt("Tag to add (for example: ramadan, ksa-food, warm):"); if (t) bulk({ tag: t }, {}); }}><Tag size={14} /> Tag</button>
          <button className="btn-ghost py-1.5 text-sm" onClick={exportCsv}><Download size={14} /> Export</button>
          <button className="ml-auto px-2 text-xs text-zinc-500 hover:text-mineral" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="card grid place-items-center gap-3 p-12 text-center">
          <p className="text-zinc-300">No companies match these filters.</p>
          <button className="btn-ghost" onClick={() => setF((x) => ({ ...EMPTY, view: x.view }))}>Clear filters</button>
        </div>
      ) : f.view === "board" ? (
        <Board rows={filtered} byId={byId} onOpen={setPeek} onMove={moveStage} />
      ) : f.view === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((r) => <CardItem key={r.id} r={r} owner={r.owner_id ? byId[r.owner_id] : undefined} onOpen={() => setPeek(r.id)} selected={selected.has(r.id)} onSelect={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} />)}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-sm">
              <thead className="sticky top-0 z-10 bg-panel text-left text-xs uppercase tracking-[.06em] text-zinc-500">
                <tr className="border-b border-line">
                  <th className="w-10 py-3 pl-4"><input type="checkbox" aria-label="Select all shown" checked={allShownSelected} onChange={() => setSelected((s) => { const n = new Set(s); shown.forEach((r) => (allShownSelected ? n.delete(r.id) : n.add(r.id))); return n; })} className="h-4 w-4 accent-[#e5f06a]" /></th>
                  <Th k="company" f={f} set={setF}>Company</Th>
                  <Th k="stage" f={f} set={setF}>Stage</Th>
                  <th className="py-3 pr-3 font-medium">Owner</th>
                  <Th k="fit" f={f} set={setF}>Fit</Th>
                  <th className="py-3 pr-3 font-medium">Reach</th>
                  <Th k="next" f={f} set={setF}>Next action</Th>
                  <Th k="contacted" f={f} set={setF}>Contacted</Th>
                  <Th k="notes" f={f} set={setF}>Latest note</Th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const o = r.owner_id ? byId[r.owner_id] : undefined;
                  const overdue = r.next_action_at && new Date(r.next_action_at).getTime() < startOfToday();
                  return (
                    <tr key={r.id} onClick={() => setPeek(r.id)} className={`cursor-pointer border-b border-line/70 transition last:border-0 hover:bg-white/[.025] ${peek === r.id ? "bg-white/[.04]" : ""} ${selected.has(r.id) ? "bg-citron/[.04]" : ""}`}>
                      <td className="py-3 pl-4" onClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${r.company}`} checked={selected.has(r.id)} onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(r.id)) n.delete(r.id); else n.add(r.id); return n; })} className="h-4 w-4 accent-[#e5f06a]" /></td>
                      <td className="max-w-[280px] py-3 pr-3">
                        <div className="flex items-center gap-1.5 font-medium text-mineral">{r.is_hero && <Star size={13} className="shrink-0 fill-citron text-citron" />}<span className="truncate" dir="auto">{r.company}</span>{r.do_not_contact && <span className="chip border border-coral/40 py-0 text-[10px] text-coral">Do not contact</span>}</div>
                        <div className="truncate text-xs text-zinc-500">{[r.domain, r.city, r.industry && label(r.industry)].filter(Boolean).join(" · ")}</div>
                      </td>
                      <td className="py-3 pr-3"><StageCell r={r} /></td>
                      <td className="py-3 pr-3">{o ? <span className="flex items-center gap-2"><Avatar name={o.name} color={o.color} size={22} /><span className="text-zinc-300">{o.name.split(" ")[0]}</span></span> : <span className="text-xs text-zinc-600">Unclaimed</span>}</td>
                      <td className="py-3 pr-3"><Fit n={r.fit_class} /></td>
                      <td className="py-3 pr-3"><Reach r={r} /></td>
                      <td className={`py-3 pr-3 text-xs ${overdue ? "text-coral" : "text-zinc-400"}`}>{r.next_action_at ? <>{short(r.next_action_at)} <span className="text-zinc-600">· {rel(r.next_action_at)}</span></> : <span className="text-zinc-600">Not set</span>}</td>
                      <td className="py-3 pr-3 text-xs text-zinc-400">{r.last_contacted_at ? rel(r.last_contacted_at) : <span className="text-zinc-600">Never</span>}</td>
                      <td className="max-w-[240px] py-3 pr-4 text-xs text-zinc-400">{r.last_note ? <span className="line-clamp-1" dir="auto">{r.last_note}</span> : <span className="text-zinc-600">Add one</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {f.view !== "board" && filtered.length > limit && (
        <div className="mt-4 text-center"><button className="btn-ghost" onClick={() => setLimit((l) => l + 100)}>Show {Math.min(100, filtered.length - limit)} more</button></div>
      )}

      {assign && <SmartAssign team={team} ids={selected.size ? [...selected] : filtered.filter((r) => !r.owner_id).map((r) => r.id)} fromSelection={selected.size > 0}
        onClose={() => setAssign(false)} onDone={(counts) => { setAssign(false); setSelected(new Set()); setMsg(`Assigned: ${Object.entries(counts).map(([u, n]) => `${byId[u]?.name.split(" ")[0] ?? "?"} ${n}`).join(", ")}.`); router.refresh(); }} />}
      {peekRow && <Peek r={peekRow} owner={peekRow.owner_id ? byId[peekRow.owner_id] : undefined} me={me} onClose={() => setPeek(null)} onMove={moveStage}
        onNext={(at) => { patchRows([peekRow.id], { next_action_at: at }); start(async () => { const r = await setNextAction(peekRow.id, at); if (!r.ok) setMsg(r.error); }); }}
        onNote={(n) => patchRows([peekRow.id], { n_notes: peekRow.n_notes + 1, last_note: n.body.slice(0, 140) })} />}
      {askInvalid && (
        <Dialog title={askInvalid.ids.length > 1 ? `Why are these ${askInvalid.ids.length} invalid?` : "Why is it invalid?"} onClose={() => setAskInvalid(null)}>
          <p className="mb-4 text-sm text-zinc-400">Invalid takes {askInvalid.ids.length > 1 ? "them" : "it"} out of outreach and cancels any follow-ups waiting to go. You can move {askInvalid.ids.length > 1 ? "them" : "it"} back to another stage at any time.</p>
          <InvalidReasonChoice disabled={p} onPick={(reason) => {
            const a = askInvalid;
            setAskInvalid(null);
            if (a.bulk) bulk({ stage: "invalid", reason }, { stage: "invalid", invalid_reason: reason });
            else applyStage(a.ids[0], "invalid", reason);
          }} />
        </Dialog>
      )}
    </div>
  );
}

/** The stage badge, with the kind of invalid beside it when that is the stage. */
function StageCell({ r }: { r: Row }) {
  const why = r.stage === "invalid" ? invalidReasonLabel(r.invalid_reason) : null;
  return <span className="inline-flex flex-wrap items-center gap-1.5"><StageBadge stage={r.stage} />{why && <span className="text-[11px] text-zinc-500">{why}</span>}</span>;
}

function Th({ k, f, set, children }: { k: string; f: F; set: (fn: (x: F) => F) => void; children: React.ReactNode }) {
  const on = f.sort === k;
  return (
    <th className="py-3 pr-3 font-medium">
      <button onClick={() => set((x) => ({ ...x, sort: k, dir: on && x.dir === "desc" ? "asc" : "desc" }))} className={`inline-flex items-center gap-1 uppercase hover:text-mineral ${on ? "text-mineral" : ""}`}>
        {children} {on ? (f.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />) : <ArrowUpDown size={12} className="opacity-40" />}
      </button>
    </th>
  );
}

function Fit({ n }: { n: number | null }) {
  if (!n) return <span className="text-xs text-zinc-600">–</span>;
  return <span className="inline-flex gap-0.5" title={`${n} of 5`}>{[1, 2, 3, 4, 5].map((i) => <span key={i} className={`h-1.5 w-3 rounded-full ${i <= n ? "bg-citron" : "bg-zinc-700"}`} />)}</span>;
}
function Reach({ r }: { r: Row }) {
  const on = "text-zinc-200", off = "text-zinc-700";
  return (
    <span className="inline-flex items-center gap-2">
      <Mail size={14} className={r.n_emails ? on : off} aria-label={r.n_emails ? "Has email" : "No email"} />
      <Phone size={14} className={r.n_phones ? on : off} aria-label={r.n_phones ? "Has phone" : "No phone"} />
      <MessageCircle size={14} className={r.has_whatsapp ? on : off} aria-label={r.has_whatsapp ? "Has WhatsApp" : "No WhatsApp"} />
    </span>
  );
}

function FilterPanel({ f, team, facets, toggle, set, onClose }: {
  f: F; team: Member[]; facets: Record<"city" | "industry" | "source" | "tag" | "service", [string, number][]>;
  toggle: (k: (typeof LISTS)[number], v: string) => void; set: <K extends keyof F>(k: K, v: F[K]) => void; onClose: () => void;
}) {
  const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick} className={`chip py-1.5 ${on ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>{on && <Check size={12} />}{children}</button>
  );
  const Group = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <div><div className="label mb-2">{title}</div><div className="flex flex-wrap gap-1.5">{children}</div></div>
  );
  return (
    <div className="card mb-3 space-y-5 p-4 md:p-5">
      <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-semibold"><span className="dot text-citron" /> Filters</h2><button onClick={onClose} className="rounded-full p-1.5 text-zinc-500 hover:bg-raised hover:text-mineral" aria-label="Close filters"><X size={16} /></button></div>
      <Group title="Stage">{STAGES.map((s) => <Chip key={s.key} on={f.stage.includes(s.key)} onClick={() => toggle("stage", s.key)}>{s.label}</Chip>)}</Group>
      <Group title="Owner">
        <Chip on={f.owner.includes("none")} onClick={() => toggle("owner", "none")}>Unclaimed</Chip>
        {team.map((t) => <Chip key={t.id} on={f.owner.includes(t.id)} onClick={() => toggle("owner", t.id)}>{t.name.split(" ")[0]}</Chip>)}
      </Group>
      <div className="grid gap-5 md:grid-cols-2">
        <Group title="City">{facets.city.map(([v, n]) => <Chip key={v} on={f.city.includes(v)} onClick={() => toggle("city", v)}>{v} <span className="opacity-60">{n}</span></Chip>)}</Group>
        <Group title="Industry">{facets.industry.map(([v, n]) => <Chip key={v} on={f.industry.includes(v)} onClick={() => toggle("industry", v)}>{label(v)} <span className="opacity-60">{n}</span></Chip>)}</Group>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Group title="How to reach them">
          {[["email", "Has email"], ["phone", "Has phone"], ["whatsapp", "Has WhatsApp"], ["none", "No contact info"]].map(([v, l]) => <Chip key={v} on={f.contact.includes(v)} onClick={() => toggle("contact", v)}>{l}</Chip>)}
        </Group>
        <Group title="Fit rating">
          {[0, 3, 4, 5].map((n) => <Chip key={n} on={f.fit === n} onClick={() => set("fit", n)}>{n ? `${n}+ stars` : "Any"}</Chip>)}
        </Group>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Group title="Next action">
          {[["", "Any"], ["overdue", "Overdue"], ["today", "Today"], ["week", "This week"], ["none", "Not set"]].map(([v, l]) => <Chip key={v} on={f.next === v} onClick={() => set("next", v)}>{l}</Chip>)}
        </Group>
        <Group title="Last contacted">
          {[["", "Any"], ["never", "Never"], ["7", "Over 7 days ago"], ["30", "Over 30 days ago"]].map(([v, l]) => <Chip key={v} on={f.touched === v} onClick={() => set("touched", v)}>{l}</Chip>)}
        </Group>
      </div>
      <Group title="Services to offer">{SERVICES.map((v) => <Chip key={v} on={f.service.includes(v)} onClick={() => toggle("service", v)}>{v}</Chip>)}</Group>
      <div className="grid gap-5 md:grid-cols-2">
        <Group title="Source">{facets.source.map(([v, n]) => <Chip key={v} on={f.source.includes(v)} onClick={() => toggle("source", v)}>{label(v)} <span className="opacity-60">{n}</span></Chip>)}</Group>
        <Group title="Tags">{facets.tag.length ? facets.tag.map(([v, n]) => <Chip key={v} on={f.tag.includes(v)} onClick={() => toggle("tag", v)}>{v} <span className="opacity-60">{n}</span></Chip>) : <span className="text-xs text-zinc-500">No tags yet. Select companies and tap Tag.</span>}</Group>
      </div>
      <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={f.dnc} onChange={(e) => set("dnc", e.target.checked)} className="h-4 w-4 accent-[#e5f06a]" /> Show companies marked do not contact</label>
    </div>
  );
}

function CardItem({ r, owner, onOpen, selected, onSelect }: { r: Row; owner?: Member; onOpen: () => void; selected: boolean; onSelect: () => void }) {
  return (
    <div onClick={onOpen} className={`card cursor-pointer p-4 transition hover:border-zinc-500 ${selected ? "border-citron/50" : ""}`}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-medium">{r.is_hero && <Star size={13} className="shrink-0 fill-citron text-citron" />}<span className="truncate" dir="auto">{r.company}</span></div>
          <div className="truncate text-xs text-zinc-500">{[r.domain, r.city].filter(Boolean).join(" · ")}</div>
        </div>
        <input type="checkbox" checked={selected} onClick={(e) => e.stopPropagation()} onChange={onSelect} aria-label={`Select ${r.company}`} className="mt-1 h-4 w-4 shrink-0 accent-[#e5f06a]" />
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2"><StageCell r={r} /><Fit n={r.fit_class} /><Reach r={r} /></div>
      {r.last_note ? <p className="mb-3 line-clamp-2 text-xs text-zinc-400" dir="auto"><StickyNote size={12} className="mr-1 inline" />{r.last_note}</p> : null}
      <div className="flex items-center justify-between text-xs text-zinc-500">
        {owner ? <span className="flex items-center gap-1.5"><Avatar name={owner.name} color={owner.color} size={20} />{owner.name.split(" ")[0]}</span> : <span>Unclaimed</span>}
        <span>{r.next_action_at ? <><CalendarClock size={12} className="mr-1 inline" />{short(r.next_action_at)}</> : rel(r.updated_at)}</span>
      </div>
    </div>
  );
}

function Board({ rows, byId, onOpen, onMove }: { rows: Row[]; byId: Record<string, Member>; onOpen: (id: string) => void; onMove: (id: string, s: Stage) => void }) {
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0">
      {STAGES.map((s) => {
        const col = rows.filter((r) => r.stage === s.key);
        return (
          <div key={s.key}
            onDragOver={(e) => { e.preventDefault(); setOver(s.key); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData("text/plain"); if (id) onMove(id, s.key); }}
            className={`flex w-72 shrink-0 snap-start flex-col rounded-[20px] border p-2 transition ${over === s.key ? "border-citron/60 bg-citron/[.03]" : "border-line bg-panel/50"}`}>
            <div className="mb-2 flex items-center justify-between px-2 pt-1"><StageBadge stage={s.key} /><span className="text-xs text-zinc-500">{col.length}</span></div>
            <div className="max-h-[70vh] space-y-2 overflow-y-auto pr-0.5">
              {col.slice(0, 80).map((r) => {
                const o = r.owner_id ? byId[r.owner_id] : undefined;
                return (
                  <div key={r.id} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", r.id)} onClick={() => onOpen(r.id)}
                    className="cursor-grab rounded-2xl border border-line bg-panel p-3 text-sm transition hover:border-zinc-500 active:cursor-grabbing">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0"><div className="flex items-center gap-1 font-medium">{r.is_hero && <Star size={12} className="shrink-0 fill-citron text-citron" />}<span className="truncate" dir="auto">{r.company}</span></div>
                        <div className="truncate text-xs text-zinc-500">{[r.city, r.industry && label(r.industry)].filter(Boolean).join(" · ")}</div></div>
                      {o && <Avatar name={o.name} color={o.color} size={22} />}
                    </div>
                    {r.stage === "invalid" && invalidReasonLabel(r.invalid_reason) && <div className="mt-1 text-[11px] text-zinc-500">{invalidReasonLabel(r.invalid_reason)}</div>}
                    <div className="mt-2 flex items-center justify-between"><Fit n={r.fit_class} />{r.n_notes > 0 && <span className="flex items-center gap-1 text-xs text-zinc-500"><StickyNote size={12} />{r.n_notes}</span>}</div>
                  </div>
                );
              })}
              {col.length > 80 && <p className="px-2 py-1 text-center text-xs text-zinc-500">{col.length - 80} more. Narrow it with filters.</p>}
              {col.length === 0 && <p className="px-2 py-6 text-center text-xs text-zinc-600">Drop a card here</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Peek({ r, owner, me, onClose, onMove, onNext, onNote }: { r: Row; owner?: Member; me: { id: string; lead: boolean }; onClose: () => void; onMove: (id: string, s: Stage) => void; onNext: (at: string | null) => void; onNote: (n: Note) => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  useEffect(() => { let live = true; setNotes(null); listNotes(r.id).then((n) => live && setNotes(JSON.parse(JSON.stringify(n)))); return () => { live = false; }; }, [r.id]);
  const nextVal = r.next_action_at ? new Date(new Date(r.next_action_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : "";
  const canEdit = me.lead || r.owner_id === me.id;
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50 md:bg-black/30" onClick={onClose} />
      <aside className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-[24px] border border-line bg-ink p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[460px] md:rounded-none md:border-y-0 md:border-r-0">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-xl font-semibold" dir="auto">{r.is_hero && <Star size={16} className="shrink-0 fill-citron text-citron" />}<span className="break-words">{r.company}</span></h2>
            <p className="text-sm text-zinc-400">{[r.city, r.country, r.industry && label(r.industry)].filter(Boolean).join(" · ")}</p>
            {r.website && <a href={r.website} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-blue hover:underline">{r.domain} <ExternalLink size={12} /></a>}
          </div>
          <button onClick={onClose} className="rounded-full p-2 text-zinc-400 hover:bg-raised hover:text-mineral" aria-label="Close"><X size={18} /></button>
        </div>

        {canEdit && (r.stage === "new" || r.stage === "researched") && !r.do_not_contact ? (
          <Link href={`/prospects/${r.id}`} className="btn-primary mb-4 w-full justify-center py-2.5"><PenLine size={15} /> {r.stage === "researched" ? "Finish the email" : "Research and write the email"}</Link>
        ) : (
          <Link href={`/prospects/${r.id}`} className="btn-ghost mb-4 w-full justify-center py-2.5">Open the full page <ArrowRight size={15} /></Link>
        )}

        <div className="mb-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl border border-line p-3"><div className="label">Owner</div>{owner ? <span className="flex items-center gap-2"><Avatar name={owner.name} color={owner.color} size={22} />{owner.name}</span> : <span className="flex items-center gap-1.5 text-zinc-400"><UserRound size={14} /> Unclaimed</span>}</div>
          <div className="rounded-2xl border border-line p-3"><div className="label">Fit</div><Fit n={r.fit_class} /></div>
          <div className="rounded-2xl border border-line p-3"><div className="label">Reach</div><Reach r={r} /></div>
          <label className="rounded-2xl border border-line p-3"><span className="label">Next action</span>
            <input type="date" disabled={!canEdit} defaultValue={nextVal} onChange={(e) => onNext(e.target.value ? new Date(e.target.value + "T09:00").toISOString() : null)} className="w-full bg-transparent text-sm text-zinc-200 outline-none [color-scheme:dark]" />
          </label>
        </div>

        <div className="mb-5">
          <div className="label mb-2">Stage</div>
          <div className="flex flex-wrap gap-1.5">
            {STAGES.map((s) => (
              <button key={s.key} disabled={!canEdit} title={s.hint} onClick={() => onMove(r.id, s.key)} className={`chip py-1.5 ${r.stage === s.key ? s.tone : "border border-zinc-700 text-zinc-500 hover:text-zinc-200"}`}>{s.label}</button>
            ))}
          </div>
          {r.stage === "invalid" && <p className="mt-2 text-xs text-zinc-500">Marked invalid{invalidReasonLabel(r.invalid_reason) ? `: ${invalidReasonLabel(r.invalid_reason)!.toLowerCase()}` : ""}. Tap Invalid again to change why, or another stage to bring it back.</p>}
          {r.stage === "no_need" && <p className="mt-2 text-xs text-zinc-500">Doing well already and doesn&apos;t need our services. Tap another stage to bring it back.</p>}
        </div>

        <div className="mb-3 flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-semibold"><span className="dot text-citron" /> Notes</h3>
          <Link href={`/prospects/${r.id}`} className="btn-ghost py-1.5 text-xs">Open full page <ExternalLink size={12} /></Link></div>
        {notes === null ? <p className="text-sm text-zinc-500">Loading notes…</p> : <Notes key={r.id} prospectId={r.id} initial={notes} meId={me.id} isLead={me.lead} compact onAdded={onNote} />}
      </aside>
    </>
  );
}


function SmartAssign({ team, ids, fromSelection, onClose, onDone }: { team: Member[]; ids: string[]; fromSelection: boolean; onClose: () => void; onDone: (c: Record<string, number>) => void }) {
  const workers = team.filter((t) => t.role !== "owner");
  const [people, setPeople] = useState<string[]>(workers.filter((t) => t.role === "member").map((t) => t.id));
  const [group, setGroup] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [p, start] = useTransition();
  return (
    <Dialog title="Smart assign" onClose={onClose}>
      <p className="text-sm text-zinc-400">{ids.length} {fromSelection ? "selected" : "not-yet-assigned"} prospect{ids.length === 1 ? "" : "s"} will be shared out. People with fewer open prospects get more, so the load evens out, and nobody's list overlaps with anyone else's.</p>
      <div className="mt-4 label">Share between</div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {workers.map((t) => <button key={t.id} onClick={() => setPeople((x) => (x.includes(t.id) ? x.filter((y) => y !== t.id) : [...x, t.id]))} className={`chip py-1.5 ${people.includes(t.id) ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{people.includes(t.id) && <Check size={12} />}{t.name}</button>)}
      </div>
      <label className="mt-4 flex items-start gap-2 text-sm text-zinc-300"><input type="checkbox" checked={group} onChange={(e) => setGroup(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#e5f06a]" /><span>Keep each city and industry with one person<span className="block text-xs text-zinc-500">For example, all Riyadh real estate goes to the same person, so they build a feel for that market.</span></span></label>
      {err && <p className="mt-3 text-sm text-coral">{err}</p>}
      <div className="mt-5 flex justify-end gap-2"><button onClick={onClose} className="btn-ghost">Cancel</button>
        <button disabled={p || !ids.length || !people.length} onClick={() => start(async () => { const r = await smartAssign(ids, people, { group, onlyUnassigned: !fromSelection }); if (!r.ok) return setErr(r.error); onDone(r.data); })} className="btn-primary">{p ? <Loader2 size={15} className="animate-spin" /> : <Shuffle size={15} />} Assign {ids.length}</button>
      </div>
    </Dialog>
  );
}
