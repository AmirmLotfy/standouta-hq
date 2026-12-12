import { redirect } from "next/navigation";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { PageHead } from "@/components/ui";
import { BriefsApp, type Brief } from "@/components/briefs-app";

export const dynamic = "force-dynamic";
export const metadata = { title: "Briefs · Standouta HQ" };

export default async function Briefs({ searchParams }: { searchParams: Promise<{ open?: string; new?: string }> }) {
  const me = await getMe();
  if (!isLead(me.role)) redirect("/");
  const sp = await searchParams;
  const briefs = await q<Brief>(`select b.*, p.company, p.city, p.industry, p.stage, p.website, a.full_name author, a.color author_color, left(md5(a.avatar), 8) author_v, r.full_name replier
    from prospect_briefs b join prospects p on p.id = b.prospect_id left join members a on a.user_id = b.author_id left join members r on r.user_id = b.replied_by
    where b.status <> 'draft' or b.author_id = $1 order by case b.status when 'sent' then 0 when 'changes' then 1 when 'draft' then 2 when 'approved' then 3 else 4 end, b.updated_at desc limit 200`, [me.user_id]);
  const fresh = sp.new && /^[0-9a-f-]{36}$/.test(sp.new) ? await one<{ id: string; company: string }>("select id, company from prospects where id = $1", [sp.new]) : null;
  const waiting = briefs.filter((b) => b.status === "sent").length;
  return (
    <div>
      <PageHead title="Briefs" sub={me.role === "owner"
        ? (waiting ? `${waiting} brief${waiting > 1 ? "s" : ""} waiting for your answer.` : "Nouran's notes on prospects worth special effort. Nothing waiting right now.")
        : "Tell Amir which prospects deserve special effort and what to prepare before anyone contacts them."} />
      <BriefsApp briefs={JSON.parse(JSON.stringify(briefs))} me={{ id: me.user_id, owner: me.role === "owner" }} openId={sp.open ?? null} fresh={fresh} />
    </div>
  );
}
