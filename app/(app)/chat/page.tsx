import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members } from "@/lib/data";
import { chatUnread } from "@/app/team-actions";
import { ChatApp, type Ticket } from "@/components/chat-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "Chat · Standouta HQ" };

export default async function Chat({ searchParams }: { searchParams: Promise<{ c?: string; dm?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const team = (await members()).map((m) => ({ user_id: m.user_id, full_name: m.full_name, color: m.color, avatar_v: m.avatar_v, role: m.role }));
  let channel = sp.c ?? "general";
  if (sp.dm && team.some((t) => t.user_id === sp.dm) && sp.dm !== me.user_id) channel = `dm:${[me.user_id, sp.dm].sort().join(":")}`;
  if (!(channel === "general" || /^dm:[^:]+:[^:]+$/.test(channel) && channel.slice(3).split(":").includes(me.user_id) || /^ticket:[0-9a-f-]{36}$/.test(channel))) channel = "general";
  const [tickets, unread, last, online] = await Promise.all([
    q<Ticket>(`select t.id, t.number, t.title, t.body, t.kind, t.priority, t.status, t.created_by, a.full_name creator, t.assignee_id, b.full_name assignee, t.due_at, t.prospect_id, p.company, t.client_id, c.name client, t.created_at, t.updated_at, t.closed_at
       from tickets t left join members a on a.user_id = t.created_by left join members b on b.user_id = t.assignee_id left join prospects p on p.id = t.prospect_id left join clients c on c.id = t.client_id
       where t.status <> 'done' or t.closed_at > now() - interval '14 days'
       order by t.status = 'done', case t.priority when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end, t.due_at nulls last, t.updated_at desc limit 200`),
    chatUnread(),
    q<{ channel: string; body: string; at: string; author: string | null }>(`select distinct on (c.channel) c.channel, c.body, c.created_at at, m.full_name author from chat_messages c left join members m on m.user_id = c.author_id
       where c.channel = 'general' or (c.channel like 'dm:%' and position($1 in c.channel) > 0) order by c.channel, c.created_at desc`, [me.user_id]),
    q<{ user_id: string }>("select user_id from member_days where day = (now() at time zone 'Africa/Cairo')::date and last_seen > now() - interval '3 minutes'"),
  ]);
  const ticketOpen = channel.startsWith("ticket:") ? await one("select 1 from tickets where id = $1", [channel.slice(7)]) : true;
  if (!ticketOpen) channel = "general";
  return (
    <ChatApp me={{ id: me.user_id, name: me.full_name, lead: isLead(me.role), owner: me.role === "owner" }} team={team} channel={channel}
      tickets={JSON.parse(JSON.stringify(tickets))} unread={unread} last={JSON.parse(JSON.stringify(last))} online={online.map((o) => o.user_id)} />
  );
}
