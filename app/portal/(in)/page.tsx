import Link from "next/link";
import { ArrowUpRight, Link2, CalendarCheck, Mail } from "lucide-react";
import { requirePortal } from "@/lib/portal";
import { q } from "@/lib/db";
import { P } from "@/lib/portal-i18n";
import { portalProjects, portalUpdates, portalDocs, accountManager } from "@/lib/portal-data";
import { NewRequest, MeetingRequest } from "@/components/portal-forms";
import { totals, fmtMoney, fmtDate, type DocItem } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function PortalHome() {
  const u = await requirePortal();
  const w = P[u.language];
  const lang = u.language;
  const [projects, updates, docs, am, requests, meetings] = await Promise.all([
    portalProjects(u), portalUpdates(u), portalDocs(u), accountManager(u),
    q<{ id: string; title: string; status: string }>("select id, title, status from client_requests where client_id = $1 and status not in ('done','declined') order by updated_at desc limit 6", [u.client_id]),
    q<{ id: string; topic: string; confirmed_at: string }>("select mr.id, mr.topic, mr.confirmed_at from meeting_requests mr where mr.client_id = $1 and mr.status = 'confirmed' and mr.confirmed_at > now() order by mr.confirmed_at limit 3", [u.client_id]),
  ]);
  const action = docs.filter((d) => (["quote", "contract"].includes(d.kind) && ["sent", "viewed"].includes(d.status)) || (d.kind === "invoice" && ["sent", "viewed", "partial"].includes(d.status)));
  const waiting = await q<{ id: string; title: string }>("select id, title from client_requests where client_id = $1 and status = 'waiting_client'", [u.client_id]);
  const pjOpts = projects.filter((p) => p.status !== "delivered").map((p) => ({ id: p.id, name: p.name }));

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="text-3xl font-semibold sm:text-4xl" dir="auto">{w.hello} {/^(info|sales|hello|contact|admin|support|office|team|marketing)$/i.test(u.name.trim()) ? u.client_name : u.name.split(" ")[0]}</h1><p className="mt-1 text-[#6d6e67]">{w.welcome}</p></div>
        {am && <a href={`mailto:${am.email}`} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm shadow-sm hover:shadow"><span className="grid h-9 w-9 place-items-center rounded-full text-xs font-semibold" style={{ background: am.color }}>{am.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span><span><span className="block text-xs text-[#8a8b83]">{w.yourAm}</span><span className="font-medium">{am.name}</span></span><Mail size={15} className="text-[#8a8b83]" /></a>}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-[.14em] text-[#6d6e67]">{w.needsYou}</h2>
        {action.length + waiting.length === 0 ? <div className="rounded-2xl bg-white/60 px-5 py-4 text-sm text-[#6d6e67]">{w.nothingNeeded}</div> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {action.map((d) => (
              <a key={d.id} href={`/d/${d.public_token}`} className="group flex items-center gap-4 rounded-2xl bg-[#20211f] p-4 text-white">
                <div className="min-w-0 flex-1">
                  <div className="text-xs uppercase tracking-wider text-[#e5f06a]">{w.docKinds[d.kind]} {d.number}</div>
                  <div className="truncate font-medium" dir="auto">{d.title}</div>
                  <div className="text-sm text-[#b9bab2]">{d.kind !== "contract" && fmtMoney(totals({ items: d.items as DocItem[], discount: d.discount, vat_pct: d.vat_pct }).total - (d.kind === "invoice" ? Number(d.paid_amount) : 0), d.currency, lang)}{d.due_date && d.kind !== "contract" ? ` · ${d.kind === "invoice" ? w.due : w.validUntil} ${fmtDate(d.due_date, lang)}` : ""}</div>
                </div>
                <span className="shrink-0 rounded-full bg-[#e5f06a] px-3.5 py-1.5 text-sm font-semibold text-[#20211f]">{d.kind === "quote" ? w.acceptQuote : d.kind === "contract" ? w.signContract : w.payInvoice}</span>
              </a>
            ))}
            {waiting.map((r) => <Link key={r.id} href={`/portal/requests/${r.id}`} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#20211f] bg-white p-4"><span className="min-w-0"><span className="block text-xs uppercase tracking-wider text-[#8a8b83]">{w.status.waiting_client}</span><span className="block truncate font-medium" dir="auto">{r.title}</span></span><ArrowUpRight size={18} /></Link>)}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-[.14em] text-[#6d6e67]">{w.projects}</h2>
        {projects.length === 0 ? <div className="rounded-2xl bg-white/60 px-5 py-4 text-sm text-[#6d6e67]">{w.noProjects}</div> : (
          <div className="grid gap-3 md:grid-cols-2">
            {projects.map((p) => { const pct = p.total ? Math.round((p.done / p.total) * 100) : p.status === "delivered" ? 100 : 0; return (
              <Link key={p.id} href={`/portal/projects/${p.id}`} className="rounded-2xl bg-white p-5 shadow-sm transition hover:shadow-md">
                <div className="flex items-start justify-between gap-3"><h3 className="text-lg font-semibold" dir="auto">{p.name}</h3><ArrowUpRight size={18} className="shrink-0 text-[#8a8b83]" /></div>
                {p.summary && <p className="mt-1 line-clamp-2 text-sm text-[#6d6e67]" dir="auto">{p.summary}</p>}
                <div className="mt-4 flex justify-between text-xs text-[#6d6e67]"><span>{w.progress}</span><span>{p.done}/{p.total} {w.milestones} · {pct}%</span></div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#e8e9e3]"><div className="h-full rounded-full bg-[#20211f]" style={{ width: `${pct}%` }} /></div>
              </Link>
            ); })}
          </div>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-[.14em] text-[#6d6e67]">{w.latest}</h2>
          {updates.length === 0 ? <div className="rounded-2xl bg-white/60 px-5 py-4 text-sm text-[#6d6e67]">{w.noUpdates}</div> : (
            <ol className="space-y-3">
              {updates.slice(0, 8).map((x) => (
                <li key={x.id} className="rounded-2xl bg-white p-4 shadow-sm">
                  <div className="text-xs text-[#8a8b83]">{x.author?.split(" ")[0]} · {x.project} · {fmtDate(x.created_at, lang)}</div>
                  <p className="mt-1 whitespace-pre-line text-[15px]" dir="auto">{x.body}</p>
                  {x.link && <a href={x.link} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium underline"><Link2 size={14} /> {x.link.replace(/^https:\/\//, "").slice(0, 48)}</a>}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="space-y-4">
          <div className="space-y-3"><NewRequest w={w} projects={pjOpts} /><MeetingRequest w={w} projects={pjOpts} /></div>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-semibold">{w.openRequests}</h3>
            {requests.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.none}</p> : requests.map((r) => <Link key={r.id} href={`/portal/requests/${r.id}`} className="flex justify-between gap-2 py-1.5 text-sm hover:underline"><span className="truncate" dir="auto">{r.title}</span><span className="shrink-0 text-xs text-[#8a8b83]">{w.status[r.status]}</span></Link>)}
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <h3 className="mb-2 text-sm font-semibold">{w.upcoming}</h3>
            {meetings.length === 0 ? <p className="text-sm text-[#8a8b83]">{w.none}</p> : meetings.map((m) => <Link key={m.id} href="/portal/meetings" className="flex items-center gap-2 py-1.5 text-sm"><CalendarCheck size={15} /><span className="truncate" dir="auto">{m.topic}</span><span className="ms-auto shrink-0 text-xs text-[#8a8b83]"><LocalTime iso={m.confirmed_at} tz={u.tz} /></span></Link>)}
          </div>
        </div>
      </section>
    </div>
  );
}

function LocalTime({ iso, tz }: { iso: string; tz: string }) {
  return <time dateTime={new Date(iso).toISOString()}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso))}</time>;
}
