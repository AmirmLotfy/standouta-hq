import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members } from "@/lib/data";
import { ProspectsWorkspace, type Row, type View } from "@/components/prospects-workspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Prospects · Standouta HQ" };

export default async function Prospects() {
  const me = await getMe();
  const [rows, team, views] = await Promise.all([
    q<Row>(`select p.id, p.company, p.domain, p.website, p.city, p.country, p.industry, p.stage, p.invalid_reason, p.is_hero, p.owner_id, p.fit_class,
              p.do_not_contact, p.source, p.tags, p.suggested_services services, p.whatsapp is not null as has_whatsapp,
              coalesce(array_length(p.emails,1),0) + (select count(*)::int from contacts c where c.prospect_id = p.id and c.email is not null) as n_emails,
              coalesce(array_length(p.phones,1),0) as n_phones,
              p.next_action_at, p.last_contacted_at, p.last_reply_at, p.deal_value, p.currency, p.created_at, p.updated_at,
              (select count(*)::int from notes n where n.prospect_id = p.id) as n_notes,
              (select left(n.body, 140) from notes n where n.prospect_id = p.id order by n.pinned desc, n.created_at desc limit 1) as last_note,
              exists (select 1 from research r where r.prospect_id = p.id) as researched
       from prospects p ${isLead(me.role) ? "" : "where p.owner_id = $1"} order by p.updated_at desc`, isLead(me.role) ? [] : [me.user_id]),
    members(),
    q<View>(`select id, name, query, shared, user_id = $1 as mine from saved_views where user_id = $1 or shared order by created_at`, [me.user_id]),
  ]);
  return (
    <ProspectsWorkspace
      rows={JSON.parse(JSON.stringify(rows))}
      team={team.map((t) => ({ id: t.user_id, name: t.full_name, color: t.color, role: t.role }))}
      views={views}
      me={{ id: me.user_id, lead: isLead(me.role) }}
    />
  );
}
