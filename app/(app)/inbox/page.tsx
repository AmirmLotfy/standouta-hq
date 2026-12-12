import Link from "next/link";
import { Search, ArrowDownLeft, ArrowUpRight, Clock, AlertTriangle, Reply, ArrowLeft } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members, emailScope } from "@/lib/data";
import { Avatar, Empty } from "@/components/ui";
import { ago, isArabic } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Email · Standouta HQ" };

type Thread = { prospect_id: string; company: string; owner_id: string | null; owner: string | null; owner_color: string | null; last_at: string; last_dir: string; last_subject: string | null; last_body: string | null; last_status: string;
  n: number; n_in: number; scheduled: number; failed: number; needs_reply: boolean };
const FILTERS = [["all", "All"], ["needs", "Needs a reply"], ["replies", "Replies"], ["sent", "Sent"], ["scheduled", "Scheduled"], ["failed", "Failed"]] as const;

export default async function Inbox({ searchParams }: { searchParams: Promise<{ f?: string; q?: string; who?: string; p?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const f = FILTERS.some(([k]) => k === sp.f) ? sp.f! : "all";
  const needle = (sp.q ?? "").trim();
  const lead = isLead(me.role);
  const who = lead ? sp.who ?? "" : "";
  const scope = emailScope(me, "e");
  const threads = await q<Thread>(`
    with t as (
      select e.prospect_id,
        count(*)::int n,
        count(*) filter (where e.direction = 'in')::int n_in,
        count(*) filter (where e.status = 'scheduled')::int scheduled,
        count(*) filter (where e.status = 'failed')::int failed,
        max(coalesce(e.sent_at, e.created_at)) filter (where e.status not in ('draft','cancelled','scheduled')) last_at,
        max(coalesce(e.sent_at, e.created_at)) filter (where e.direction = 'in') last_in,
        max(coalesce(e.sent_at, e.created_at)) filter (where e.direction = 'out' and e.status = 'sent') last_out
      from emails e where e.prospect_id is not null and e.status <> 'draft' and ${scope} group by e.prospect_id
    )
    select t.*, p.company, p.owner_id, m.full_name owner, m.color owner_color,
      (t.last_in is not null and (t.last_out is null or t.last_in > t.last_out)) needs_reply,
      l.direction last_dir, l.subject last_subject, left(l.body, 180) last_body, l.status last_status
    from t join prospects p on p.id = t.prospect_id left join members m on m.user_id = p.owner_id
    left join lateral (select direction, subject, body, status from emails e2 where e2.prospect_id = t.prospect_id and e2.status <> 'draft' order by coalesce(e2.sent_at, e2.scheduled_at, e2.created_at) desc limit 1) l on true
    where t.last_at is not null or t.scheduled > 0
      ${who ? "and p.owner_id = $1" : ""}
      ${needle ? `and (p.company ilike $${who ? 2 : 1} or exists (select 1 from emails x where x.prospect_id = t.prospect_id and (x.subject ilike $${who ? 2 : 1} or x.body ilike $${who ? 2 : 1})))` : ""}
    order by coalesce(t.last_at, now()) desc limit 300`, [...(who ? [who] : []), ...(needle ? [`%${needle}%`] : [])]);
  const list = threads.filter((t) => f === "all" || (f === "needs" && t.needs_reply) || (f === "replies" && t.n_in > 0) || (f === "sent" && t.n > t.n_in) || (f === "scheduled" && t.scheduled > 0) || (f === "failed" && t.failed > 0));
  const counts = { needs: threads.filter((t) => t.needs_reply).length, failed: threads.filter((t) => t.failed > 0).length, scheduled: threads.filter((t) => t.scheduled > 0).length };
  const open = sp.p && /^[0-9a-f-]{36}$/.test(sp.p) ? threads.find((t) => t.prospect_id === sp.p) ?? null : null;
  const messages = open ? await q<{ id: string; direction: string; from_addr: string | null; to_addr: string | null; subject: string | null; body: string | null; status: string; sent_at: string | null; scheduled_at: string | null; created_at: string; step: number; sender: string | null; sender_color: string | null; error: string | null }>(
    `select e.*, m.full_name sender, m.color sender_color from emails e left join members m on m.user_id = e.sender_id where e.prospect_id = $1 and e.status <> 'draft' and ${scope} order by coalesce(e.sent_at, e.scheduled_at, e.created_at)`, [open.prospect_id]) : [];
  const team = lead ? await members() : [];
  const href = (patch: Record<string, string>) => { const u = new URLSearchParams({ ...(f !== "all" ? { f } : {}), ...(needle ? { q: needle } : {}), ...(who ? { who } : {}), ...patch }); for (const [k, v] of [...u]) if (!v || v === "all") u.delete(k); return `/inbox${u.size ? `?${u}` : ""}`; };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="h1">Email</h1><p className="muted mt-1">{lead ? "Every prospect conversation the team has, in one place." : "Your prospect conversations."} {counts.needs ? `${counts.needs} waiting for a reply.` : "Nothing waiting for a reply."}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map(([k, l]) => <Link key={k} href={href({ f: k, p: "" })} className={`chip py-1.5 ${f === k ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>{l}{k === "needs" && counts.needs ? ` · ${counts.needs}` : k === "failed" && counts.failed ? ` · ${counts.failed}` : k === "scheduled" && counts.scheduled ? ` · ${counts.scheduled}` : ""}</Link>)}
        {lead && <div className="flex items-center gap-1">{team.filter((t) => t.role !== "owner").map((t) => <Link key={t.user_id} href={href({ who: who === t.user_id ? "" : t.user_id, p: "" })} title={t.full_name} className={`rounded-full ${who === t.user_id ? "ring-2 ring-citron" : "opacity-70 hover:opacity-100"}`}><Avatar name={t.full_name} color={t.color} size={28} /></Link>)}</div>}
        <form className="relative ml-auto min-w-[200px] flex-1 sm:max-w-xs">{f !== "all" && <input type="hidden" name="f" value={f} />}{who && <input type="hidden" name="who" value={who} />}<Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" /><input name="q" defaultValue={needle} placeholder="Company, subject or words" className="input rounded-full pl-10" /></form>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className={`card overflow-hidden ${open ? "hidden lg:block" : ""}`}>
          {list.length === 0 ? <Empty>{threads.length ? "Nothing here." : "No emails yet. Messages you send from a prospect's page, and their replies, show up here."}</Empty> : (
            <div className="max-h-[calc(100dvh-14rem)] divide-y divide-line overflow-y-auto">
              {list.map((t) => (
                <Link key={t.prospect_id} href={href({ p: t.prospect_id })} className={`block px-4 py-3 transition hover:bg-white/[.025] ${open?.prospect_id === t.prospect_id ? "bg-white/[.04]" : ""}`}>
                  <div className="flex items-center gap-2">
                    {t.needs_reply ? <span className="h-2 w-2 shrink-0 rounded-full bg-citron" title="Waiting for a reply" /> : <span className="h-2 w-2 shrink-0" />}
                    <span className={`min-w-0 flex-1 truncate ${t.needs_reply ? "font-semibold" : "font-medium"}`} dir="auto">{t.company}</span>
                    {t.failed > 0 && <AlertTriangle size={13} className="text-coral" />}
                    {t.scheduled > 0 && <Clock size={13} className="text-blue" />}
                    <span className="shrink-0 text-xs text-zinc-500">{t.last_at ? ago(t.last_at) : "scheduled"}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 pl-4 text-xs text-zinc-500">
                    {t.last_dir === "in" ? <ArrowDownLeft size={12} className="text-citron" /> : <ArrowUpRight size={12} />}
                    <span className="truncate" dir="auto">{t.last_subject ?? "(no subject)"}</span>
                  </div>
                  <div className="mt-0.5 line-clamp-1 pl-4 text-xs text-zinc-600" dir="auto">{t.last_body}</div>
                  {lead && t.owner && <div className="mt-1 flex items-center gap-1 pl-4 text-[11px] text-zinc-500"><Avatar name={t.owner} color={t.owner_color} size={14} /> {t.owner.split(" ")[0]} · {t.n} message{t.n > 1 ? "s" : ""}</div>}
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className={`${open ? "" : "hidden lg:block"}`}>
          {!open ? <div className="card grid h-full min-h-[300px] place-items-center p-8 text-center text-sm text-zinc-500">Pick a conversation to read it.</div> : (
            <div className="card flex max-h-[calc(100dvh-14rem)] flex-col overflow-hidden">
              <div className="flex items-center gap-3 border-b border-line px-4 py-3">
                <Link href={href({ p: "" })} className="rounded-full p-1.5 text-zinc-400 hover:bg-raised lg:hidden" aria-label="Back"><ArrowLeft size={16} /></Link>
                <div className="min-w-0 flex-1"><div className="truncate font-semibold" dir="auto">{open.company}</div><div className="text-xs text-zinc-500">{open.n} message{open.n > 1 ? "s" : ""}{open.owner ? ` · ${open.owner}` : ""}</div></div>
                <Link href={`/prospects/${open.prospect_id}#write`} className="btn-primary py-1.5 text-sm"><Reply size={14} /> Reply</Link>
              </div>
              <ol className="flex-1 space-y-3 overflow-y-auto p-4">
                {messages.map((m) => {
                  const ar = isArabic(m.body ?? "");
                  return (
                    <li key={m.id} className={`rounded-2xl border p-4 ${m.direction === "in" ? "border-citron/30 bg-citron/[.04]" : m.status === "failed" ? "border-coral/40" : m.status === "scheduled" ? "border-dashed border-blue/40" : "border-line"}`}>
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        {m.direction === "in" ? <span className="text-citron">From {m.from_addr}</span> : <span className="inline-flex items-center gap-1">{m.sender && <Avatar name={m.sender} color={m.sender_color} size={16} />}{m.sender ?? m.from_addr} to {m.to_addr}</span>}
                        <span>·</span>
                        <span>{m.status === "scheduled" ? `Scheduled ${new Date(m.scheduled_at!).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" })}` : new Date(m.sent_at ?? m.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" })}</span>
                        {m.step > 0 && <span className="chip border border-zinc-700 py-0 text-[10px]">Follow-up {m.step}</span>}
                        {m.status === "failed" && <span className="text-coral">Didn't send{m.error ? `: ${m.error.slice(0, 80)}` : ""}</span>}
                        {m.status === "cancelled" && <span>Cancelled</span>}
                      </div>
                      {m.subject && <div className="mb-1 text-sm font-medium" dir="auto">{m.subject}</div>}
                      <p className={`whitespace-pre-line text-sm leading-6 text-zinc-300 ${ar ? "text-right" : ""}`} dir="auto">{(m.body ?? "").slice(0, 6000)}</p>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
