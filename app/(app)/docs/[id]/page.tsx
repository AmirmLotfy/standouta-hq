import { notFound, redirect } from "next/navigation";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { company, docClient, type ClientRow, type Contact } from "@/lib/biz";
import { siteUrl } from "@/lib/portal";
import { DocEditor } from "@/components/doc-editor";
import type { Doc } from "@/lib/docs";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const doc = await one<Doc>("select * from docs where id = $1", [id]);
  if (!doc) notFound();
  const [co, clients, primary, projects, catalog, events, related] = await Promise.all([
    company(),
    q<ClientRow>("select * from clients where status <> 'past' or id = $1 order by name", [doc.client_id]),
    q<Contact>("select distinct on (client_id) * from client_contacts order by client_id, is_primary desc, signs_contracts desc, created_at"),
    q<{ id: string; name: string; client_id: string | null }>("select id, name, client_id from projects order by created_at desc limit 300"),
    q("select id, name, name_ar, description, description_ar, unit, price, currency from catalog_items where active order by sort"),
    q<{ kind: string; note: string | null; created_at: string; who: string | null }>("select e.kind, e.note, e.created_at, coalesce(m.full_name, e.actor_label) who from doc_events e left join members m on m.user_id = e.actor_id where e.doc_id = $1 order by e.created_at desc limit 40", [id]),
    q<{ id: string; kind: string; number: string; title: string; status: string }>("select id, kind, number, title, status from docs where (parent_id = $1 or id = $2) and id <> $1 order by created_at", [id, doc.parent_id]),
  ]);
  if (!isLead(me.role)) {
    // Only Amir and Nouran edit documents; the rest of the team sees what the client sees.
    const c = clients.find((x) => x.id === doc.client_id);
    if (doc.is_template || (c?.account_manager_id && c.account_manager_id !== me.user_id)) notFound();
    redirect(`/d/${doc.public_token}`);
  }
  if (doc.is_template && me.role !== "owner") notFound();
  const contact = new Map(primary.map((c) => [c.client_id, c]));
  return (
    <DocEditor
      initial={JSON.parse(JSON.stringify(doc))}
      company={co}
      clients={clients.map((c) => ({ id: c.id, name: c.name, country: c.country, currency: c.currency, language: c.language, client: docClient(c, contact.get(c.id))! }))}
      projects={projects}
      catalog={JSON.parse(JSON.stringify(catalog))}
      events={JSON.parse(JSON.stringify(events))}
      related={related}
      canMoney={isLead(me.role)}
      isOwner={me.role === "owner"}
      meId={me.user_id}
      moneyAccounts={await q<{ id: string; name: string; currency: string | null }>("select id, name, currency from fin_accounts where is_money and active order by code")}
      approvers={await q<{ id: string; name: string }>("select user_id id, full_name name from members where is_active and role in ('owner','manager') and onboarded_at is not null order by role desc")}
      requester={doc.approval_requested_by ? (await one<{ full_name: string }>("select full_name from members where user_id = $1", [doc.approval_requested_by]))?.full_name ?? null : null}
      siteUrl={siteUrl()}
    />
  );
}
