import Link from "next/link";
import { Statement } from "@/components/statement";
import { clientStatement } from "@/lib/ledger";
import { notFound } from "next/navigation";
import { ArrowLeft, Globe, MapPin, FileText, Receipt, FileSignature } from "lucide-react";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members } from "@/lib/data";
import { Avatar, Section, Empty } from "@/components/ui";
import { NewDoc } from "@/components/new-doc";
import { PortalInviteButton } from "@/components/client-panels";
import { ClientForm, ContactsPanel, ProjectsPanel, RequestsPanel, MeetingsPanel } from "@/components/client-panels";
import { totals, fmtMoney, STATUS_LABEL, STATUS_TONE, type Doc, type DocStatus } from "@/lib/docs";
import { templateLists, type ClientRow } from "@/lib/biz";

export const dynamic = "force-dynamic";
const TABS = [["overview", "Projects"], ["requests", "Requests"], ["meetings", "Meetings"], ["docs", "Documents"], ["billing", "Billing"], ["people", "People & portal"], ["details", "Details"]] as const;
const ICON = { quote: FileText, invoice: Receipt, contract: FileSignature };

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const me = await getMe();
  const { id } = await params;
  const tab = (await searchParams).tab ?? "overview";
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const c = await one<ClientRow & { am_name: string | null; am_color: string | null }>("select c.*, m.full_name am_name, m.color am_color from clients c left join members m on m.user_id = c.account_manager_id where c.id = $1", [id]);
  if (!c) notFound();
  const lead = isLead(me.role);
  if (!lead && c.account_manager_id !== me.user_id) {
    const onProject = await one("select 1 from projects where client_id = $1 and account_manager_id = $2", [id, me.user_id]);
    if (!onProject && c.account_manager_id) notFound();
  }
  const [team, projects, milestones, updates, contacts, portal, requests, comments, meetings, docs] = await Promise.all([
    members(),
    q(`select p.*, (select count(*)::int from tasks t where t.project_id = p.id and t.status <> 'done') open_tasks from projects p where p.client_id = $1 order by p.status = 'delivered', p.created_at desc`, [id]),
    q("select pm.* from project_milestones pm join projects p on p.id = pm.project_id where p.client_id = $1 order by pm.sort, pm.created_at", [id]),
    q("select u.*, m.full_name author, m.color from project_updates u join projects p on p.id = u.project_id left join members m on m.user_id = u.author_id where p.client_id = $1 order by u.created_at desc limit 60", [id]),
    q("select * from client_contacts where client_id = $1 order by is_primary desc, created_at", [id]),
    q("select id, contact_id, is_active, password_hash is not null has_password, last_login_at, invited_at from portal_users where client_id = $1", [id]),
    q(`select r.*, p.name project, u.name from_name, d.number doc_number from client_requests r left join projects p on p.id = r.project_id left join portal_users u on u.id = r.portal_user_id left join docs d on d.id = r.doc_id
       where r.client_id = $1 order by r.status in ('done','declined'), case r.priority when 'urgent' then 0 when 'normal' then 1 else 2 end, r.created_at desc`, [id]),
    q(`select rc.*, coalesce(m.full_name, u.name) who, rc.member_id is not null staff from request_comments rc join client_requests r on r.id = rc.request_id left join members m on m.user_id = rc.member_id left join portal_users u on u.id = rc.portal_user_id where r.client_id = $1 order by rc.created_at`, [id]),
    q("select mr.*, u.name from_name from meeting_requests mr left join portal_users u on u.id = mr.portal_user_id where mr.client_id = $1 order by mr.status <> 'requested', mr.created_at desc", [id]),
    q<Doc>("select * from docs where client_id = $1 and not is_template order by created_at desc", [id]),
  ]);
  const { templates, contractTemplates } = await templateLists();
  const teamOpts = team.map((t) => ({ id: t.user_id, name: t.full_name, color: t.color }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (x: unknown): any => JSON.parse(JSON.stringify(x));
  const openReq = requests.filter((r) => ["open", "in_progress"].includes(r.status)).length;
  const openMeet = meetings.filter((m) => m.status === "requested").length;
  const unpaid = docs.filter((d) => d.kind === "invoice" && ["sent", "viewed", "partial"].includes(d.status)).reduce((a, d) => a + totals(d).total - Number(d.paid_amount), 0);
  const badge: Record<string, number> = { requests: openReq, meetings: openMeet };

  return (
    <div className="space-y-5">
      <Link href="/clients" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-mineral"><ArrowLeft size={15} /> Clients</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="h1" dir="auto">{c.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
            {c.am_name && <span className="inline-flex items-center gap-1.5"><Avatar name={c.am_name} color={c.am_color} size={20} /> {c.am_name}</span>}
            {(c.city || c.country) && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {[c.city, c.country].filter(Boolean).join(", ")}</span>}
            {c.website && <a href={/^https?:/.test(c.website) ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-mineral"><Globe size={13} /> {c.website.replace(/^https?:\/\//, "")}</a>}
            {c.prospect_id && <Link href={`/prospects/${c.prospect_id}`} className="hover:text-mineral">Prospect history</Link>}
            {unpaid > 0.5 && <span className="text-coral">{fmtMoney(Math.round(unpaid), c.currency)} unpaid</span>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2"><PortalInviteButton clients={[{ id: c.id, name: c.name }]} clientId={c.id} lead={lead} />
        {lead && <NewDoc clients={[{ id: c.id, name: c.name }]} defaultClient={c.id} templates={templates} contractTemplates={contractTemplates} language={c.language} />}</div>
      </div>

      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-line px-1">
        {TABS.map(([k, l]) => <Link key={k} href={`/clients/${id}?tab=${k}`} className={`shrink-0 border-b-2 px-3 py-2.5 text-sm ${tab === k ? "border-citron text-mineral" : "border-transparent text-zinc-400 hover:text-mineral"}`}>{l}{badge[k] ? <span className="ml-1.5 rounded-full bg-blue/20 px-1.5 text-[11px] text-blue">{badge[k]}</span> : null}</Link>)}
      </nav>

      {tab === "overview" && (
        <ProjectsPanel clientId={id} currency={c.currency} team={teamOpts}
          projects={json(projects.map((p) => ({ ...p, milestones: milestones.filter((m) => m.project_id === p.id), updates: updates.filter((u) => u.project_id === p.id).slice(0, 8) })))} />
      )}
      {tab === "requests" && <Section title="Requests from the client"><RequestsPanel lead={lead} team={teamOpts} requests={json(requests.map((r) => ({ ...r, comments: comments.filter((x) => x.request_id === r.id) })))} /></Section>}
      {tab === "meetings" && <Section title="Meeting requests"><MeetingsPanel meetings={json(meetings)} /></Section>}
      {tab === "docs" && (
        <Section title="Documents" action={lead ? <NewDoc clients={[{ id: c.id, name: c.name }]} defaultClient={c.id} label="New" className="btn-soft py-1.5 text-sm" templates={templates} contractTemplates={contractTemplates} language={c.language} /> : undefined}>
          {docs.length === 0 ? <Empty>No quotes, invoices or contracts yet.</Empty> : (
            <div className="divide-y divide-line">
              {docs.map((d) => { const I = ICON[d.kind]; return (
                <Link key={d.id} href={`/docs/${d.id}`} className="flex items-center gap-3 py-3 hover:text-mineral">
                  <I size={16} className="text-zinc-500" />
                  <div className="min-w-0 flex-1"><div className="truncate text-sm" dir="auto">{d.title}</div><div className="text-xs text-zinc-500">{d.number}</div></div>
                  {d.kind !== "contract" && <span className="text-sm tabular-nums">{fmtMoney(totals(d).total, d.currency)}</span>}
                  <span className={`chip py-0.5 text-[11px] ${STATUS_TONE[d.status as DocStatus]}`}>{STATUS_LABEL[d.status as DocStatus]}</span>
                </Link>
              ); })}
            </div>
          )}
        </Section>
      )}
      {tab === "billing" && <Section title="Statement of account" action={<span className="text-[11px] text-zinc-500">the client sees the same in their portal</span>}><Statement s={await clientStatement(id)} staff /></Section>}
      {tab === "people" && (
        <Section title="People and portal access">
          <p className="mb-3 text-sm text-zinc-500">Invite a contact and they get their own sign-in to the client portal, where they follow projects, see documents, send requests and ask for meetings. They only ever see {c.name}.</p>
          <ContactsPanel clientId={id} contacts={json(contacts.map((x) => ({ ...x, portal: portal.find((p) => p.contact_id === x.id) ?? null })))} />
        </Section>
      )}
      {tab === "details" && <Section title="Details"><ClientForm initial={json({ ...c, am_name: undefined, am_color: undefined })} team={teamOpts} lead={lead} /></Section>}
    </div>
  );
}
