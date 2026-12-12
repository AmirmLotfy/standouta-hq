import Link from "next/link";
import { Search, MessageSquareText, CalendarClock, Receipt, Globe2 } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members } from "@/lib/data";
import { PageHead, Avatar, Empty } from "@/components/ui";
import { AddClientButton, PortalInviteButton } from "@/components/client-panels";
import { totals, fmtMoney, type Doc } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function Clients({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const lead = isLead(me.role);
  const scope = lead ? "true" : `(c.account_manager_id = $1 or exists (select 1 from projects p where p.client_id = c.id and p.account_manager_id = $1))`;
  const args = lead ? [] : [me.user_id];
  const [clients, team, prospects, docs, inbox] = await Promise.all([
    q<{ id: string; name: string; country: string; city: string | null; industry: string | null; status: string; am: string | null; am_color: string | null; projects: number; active_projects: number; progress: number | null; open_requests: number; meeting_requests: number; portal_users: number; last_activity: string | null }>(`
      select c.id, c.name, c.country, c.city, c.industry, c.status, m.full_name am, m.color am_color,
        (select count(*)::int from projects p where p.client_id = c.id) projects,
        (select count(*)::int from projects p where p.client_id = c.id and p.status = 'active') active_projects,
        (select round(100.0 * count(*) filter (where pm.done_at is not null) / nullif(count(*),0)) from project_milestones pm join projects p on p.id = pm.project_id where p.client_id = c.id and p.status = 'active') progress,
        (select count(*)::int from client_requests r where r.client_id = c.id and r.status in ('open','in_progress')) open_requests,
        (select count(*)::int from meeting_requests r where r.client_id = c.id and r.status = 'requested') meeting_requests,
        (select count(*)::int from portal_users u where u.client_id = c.id and u.is_active and u.password_hash is not null) portal_users,
        greatest(c.updated_at, (select max(updated_at) from client_requests r where r.client_id = c.id), (select max(updated_at) from docs d where d.client_id = c.id)) last_activity
      from clients c left join members m on m.user_id = c.account_manager_id where ${scope} order by c.status = 'past', last_activity desc nulls last`, args),
    members(),
    q<{ id: string; company: string }>("select id, company from prospects where stage in ('replied','meeting','proposal','won') and id not in (select prospect_id from clients where prospect_id is not null) order by company"),
    q<Doc>("select * from docs where kind = 'invoice' and status in ('sent','viewed','partial')"),
    q<{ id: string; client_id: string; client: string; title: string; priority: string; kind: string; created_at: string; type: string }>(`
      select r.id, r.client_id, c.name client, r.title, r.priority, r.kind, r.created_at, 'request' as type from client_requests r join clients c on c.id = r.client_id where r.status = 'open' and ${scope}
      union all
      select r.id, r.client_id, c.name, r.topic, 'normal', 'meeting', r.created_at, 'meeting' from meeting_requests r join clients c on c.id = r.client_id where r.status = 'requested' and ${scope}
      order by created_at desc limit 12`, args),
  ]);
  const owed = new Map<string, { cur: string; v: number }>();
  for (const d of docs) if (d.client_id) { const x = owed.get(d.client_id) ?? { cur: d.currency, v: 0 }; x.v += totals(d).total - Number(d.paid_amount); owed.set(d.client_id, x); }
  const needle = (sp.q ?? "").trim().toLowerCase();
  const status = sp.status ?? "current";
  const list = clients.filter((c) => (status === "all" || (status === "current" ? c.status !== "past" : c.status === status)) && (!needle || [c.name, c.city, c.industry].some((x) => x?.toLowerCase().includes(needle))));
  const teamOpts = team.map((t) => ({ id: t.user_id, name: t.full_name, color: t.color }));

  return (
    <div className="space-y-5">
      <PageHead title="Clients" sub="Projects, documents, requests and the client portal, for every client." actions={<><PortalInviteButton clients={clients.filter((c) => c.status !== "past").map((c) => ({ id: c.id, name: c.name }))} lead={lead} /><AddClientButton team={teamOpts} lead={lead} prospects={prospects} /></>} />

      {inbox.length > 0 && (
        <section className="card border-blue/30 p-4 md:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold"><span className="dot text-blue" /> Waiting on the team · {inbox.length}</h2>
          <div className="divide-y divide-line">
            {inbox.map((r) => (
              <Link key={r.id} href={`/clients/${r.client_id}?tab=${r.type === "meeting" ? "meetings" : "requests"}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-mineral">
                {r.type === "meeting" ? <CalendarClock size={16} className="text-blue" /> : <MessageSquareText size={16} className={r.priority === "urgent" ? "text-coral" : "text-zinc-400"} />}
                <span className="min-w-0 flex-1 truncate" dir="auto"><span className="text-zinc-400">{r.client}:</span> {r.title}</span>
                {r.priority === "urgent" && <span className="chip bg-coral/15 py-0 text-[10px] text-coral">Urgent</span>}
                <span className="text-xs text-zinc-500">{new Date(r.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {[["current", "Current"], ["active", "Active"], ["lead", "Not signed yet"], ["paused", "Paused"], ["past", "Past"], ["all", "All"]].map(([v, l]) => (
          <Link key={v} href={`/clients?status=${v}${needle ? `&q=${encodeURIComponent(needle)}` : ""}`} className={`chip py-1.5 ${status === v ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400 hover:text-zinc-200"}`}>{l}</Link>
        ))}
        <form className="relative ml-auto min-w-[200px] flex-1 sm:max-w-xs"><input type="hidden" name="status" value={status} /><Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" /><input name="q" defaultValue={needle} placeholder="Find a client" className="input rounded-full pl-10" /></form>
      </div>

      {list.length === 0 ? <div className="card"><Empty>{clients.length ? "No clients match." : "No clients yet. Add one, or accept a quote and the client and project appear on their own."}</Empty></div> : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const o = owed.get(c.id);
            return (
              <Link key={c.id} href={`/clients/${c.id}`} className="card block p-4 transition hover:border-zinc-500">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><div className="truncate font-semibold" dir="auto">{c.name}</div><div className="truncate text-xs text-zinc-500">{[c.industry, c.city, c.country].filter(Boolean).join(" · ")}</div></div>
                  {c.am && <Avatar name={c.am} color={c.am_color} size={26} />}
                </div>
                {c.active_projects > 0 ? (
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs text-zinc-500"><span>{c.active_projects} active project{c.active_projects > 1 ? "s" : ""}</span><span>{c.progress ?? 0}%</span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-citron" style={{ width: `${c.progress ?? 0}%` }} /></div>
                  </div>
                ) : <div className="mt-4 text-xs text-zinc-500">{c.status === "lead" ? "Not signed yet" : c.status === "past" ? "Past client" : "No active project"}</div>}
                <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {c.open_requests > 0 && <span className="inline-flex items-center gap-1 text-blue"><MessageSquareText size={12} /> {c.open_requests} request{c.open_requests > 1 ? "s" : ""}</span>}
                  {c.meeting_requests > 0 && <span className="inline-flex items-center gap-1 text-blue"><CalendarClock size={12} /> Meeting asked</span>}
                  {o && o.v > 0.5 && <span className="inline-flex items-center gap-1 text-zinc-300"><Receipt size={12} /> {fmtMoney(Math.round(o.v), o.cur)} unpaid</span>}
                  <span className={`inline-flex items-center gap-1 ${c.portal_users ? "text-citron" : "text-zinc-600"}`}><Globe2 size={12} /> {c.portal_users ? "On the portal" : "No portal yet"}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
