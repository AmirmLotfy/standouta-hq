import { headers, cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/me";
import { auth } from "@/lib/auth";
import { Nav, MobileMore, NavToggle } from "@/components/nav";
import { PwaRegister } from "@/components/pwa";
import { Presence } from "@/components/presence";
import { q } from "@/lib/db";

async function signOut() {
  "use server";
  await auth.api.signOut({ headers: await headers() });
  redirect("/login");
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  if (!me.onboarded_at) redirect("/welcome");
  const [b] = await q<{ chat: number; briefs: number; review: number; inbox: number }>(`select
    (select count(*) from chat_messages c left join chat_reads r on r.user_id = $1 and r.channel = c.channel
      where c.author_id is distinct from $1 and c.created_at > coalesce(r.last_read_at, now() - interval '14 days')
        and (c.channel = 'general' or (c.channel like 'dm:%' and position($1 in c.channel) > 0) 
             or (c.channel like 'ticket:%' and ($1 = any(c.mentions) or exists (select 1 from tickets t where 'ticket:' || t.id = c.channel and $1 in (t.created_by, t.assignee_id))))))::int chat,
    (select count(*) from prospect_briefs where status = 'sent' and $2 = 'owner')::int briefs,
    (select count(*) from tasks where status = 'review' and created_by = $1)::int review,
    (select count(distinct e.prospect_id) from emails e join prospects p on p.id = e.prospect_id where e.direction = 'in' and e.created_at > now() - interval '3 days'
       and ($2 <> 'member' or p.owner_id = $1)
       and not exists (select 1 from emails o where o.prospect_id = e.prospect_id and o.direction = 'out' and o.status = 'sent' and o.sent_at > e.created_at))::int inbox`, [me.user_id, me.role]);
  const badges = { "/chat": b?.chat ?? 0, "/briefs": b?.briefs ?? 0, "/tasks": b?.review ?? 0, "/inbox": b?.inbox ?? 0 };
  const nav = (await cookies()).get("hq-nav")?.value === "hidden" ? "hidden" : "shown";
  return (
    <div id="hq-app" data-nav={nav} className="min-h-dvh">
      <NavToggle />
      <PwaRegister />
      <Nav name={me.full_name} role={me.role} signOutAction={signOut} meId={me.user_id} avatarV={me.avatar_v} badges={badges} />
      <Presence />
      <main className="hq-main mx-auto max-w-6xl px-4 pb-28 pt-6 md:ml-60 md:px-8 md:pb-12 md:pt-10">
        <MobileMore role={me.role} />
        {children}
      </main>
    </div>
  );
}
