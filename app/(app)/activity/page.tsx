import Link from "next/link";
import { getMe, isLead } from "@/lib/me";
import { q, one } from "@/lib/db";
import { members } from "@/lib/data";
import { activityDays, type DayRow } from "@/app/team-actions";
import { PageHead, Section, Avatar } from "@/components/ui";
import { InsightsCard } from "@/components/insights-card";
import { Info } from "lucide-react";

export const dynamic = "force-dynamic";
export const metadata = { title: "Activity · Standouta HQ" };

const hours = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60 ? `${m % 60}m` : ""}`.trim() : `${m}m`);
const sum = (rows: DayRow[], k: keyof DayRow) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0);

function Bars({ rows }: { rows: DayRow[] }) {
  const max = Math.max(60, ...rows.map((r) => r.minutes));
  const W = 28 * 12;
  return (
    <svg viewBox={`0 0 ${W} 90`} className="h-28 w-full" preserveAspectRatio="none" role="img" aria-label="Minutes active in HQ per day">
      {rows.map((r, i) => {
        const h = Math.max(r.minutes ? 3 : 1, (r.minutes / max) * 78);
        const wd = new Date(r.day + "T12:00:00").getDay();
        return <g key={r.day}><rect x={i * 12 + 1.5} y={84 - h} width={9} height={h} rx={2} fill={r.minutes ? "#e5f06a" : "#31332f"} opacity={wd === 5 || wd === 6 ? 0.55 : 1}><title>{`${r.day}: ${hours(r.minutes)} in HQ, ${r.emails} emails, ${r.researched} researched`}</title></rect></g>;
      })}
    </svg>
  );
}

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ who?: string }> }) {
  const me = await getMe();
  const lead = isLead(me.role);
  const sp = await searchParams;
  const team = (await members());
  const who = lead && sp.who ? sp.who : me.user_id;
  const person = team.find((t) => t.user_id === who);

  if (who === "team" && lead) {
    const people = team.filter((t) => t.role !== "owner");
    const rows = await Promise.all(people.map(async (p) => ({ p, days: await activityDays(p.user_id, 7) })));
    const last = await one<{ content: never; created_at: string }>("select content, created_at from ai_insights where scope = 'team' order by created_at desc limit 1");
    return (
      <div className="space-y-5">
        <PageHead title="Team activity" sub="The last 7 days inside HQ. Each person sees their own numbers on My activity." actions={<Switcher who="team" team={team} me={me.user_id} />} />
        <Section title="This week">
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs text-zinc-500"><th className="pb-2 font-normal">Person</th><th className="pb-2 font-normal">Time in HQ</th><th className="pb-2 font-normal">Days</th><th className="pb-2 font-normal">Researched</th><th className="pb-2 font-normal">Emails</th><th className="pb-2 font-normal">Replies</th><th className="pb-2 font-normal">Tasks done</th><th className="pb-2 font-normal">Tickets</th></tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ p, days }) => (
                  <tr key={p.user_id}>
                    <td className="py-2.5"><Link href={`/activity?who=${p.user_id}`} className="flex items-center gap-2 hover:text-citron"><Avatar name={p.full_name} color={p.color} id={p.user_id} v={p.avatar_v} size={26} />{p.full_name}</Link></td>
                    <td className="tabular-nums">{hours(sum(days, "minutes"))}</td><td className="tabular-nums">{days.filter((d) => d.minutes > 0).length}</td>
                    <td className="tabular-nums">{sum(days, "researched")}</td><td className="tabular-nums">{sum(days, "emails")}</td><td className="tabular-nums">{sum(days, "replies")}</td>
                    <td className="tabular-nums">{sum(days, "tasks_done")}</td><td className="tabular-nums">{sum(days, "tickets_done")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
        <InsightsCard target="team" initial={last ? JSON.parse(JSON.stringify(last)) : null} title="Claude's read on the team" />
      </div>
    );
  }

  const days = await activityDays(who, 28);
  const week = days.slice(-7);
  const last = await one<{ content: never; created_at: string }>("select content, created_at from ai_insights where scope = 'member' and user_id = $1 order by created_at desc limit 1", [who]);
  const today = days[days.length - 1];
  const self = who === me.user_id;
  return (
    <div className="space-y-5">
      <PageHead title={self ? "My activity" : `${person?.full_name ?? "Activity"}`} sub={self ? "Your work in HQ over the last four weeks. This is exactly what Amir and Nouran see about you." : `What ${person?.full_name.split(" ")[0]} sees on their own My activity page.`}
        actions={lead ? <Switcher who={who} team={team} me={me.user_id} /> : undefined} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[["Time in HQ this week", hours(sum(week, "minutes"))], ["Researched", sum(week, "researched")], ["Emails sent", sum(week, "emails")], ["Replies", sum(week, "replies")], ["Tasks done", sum(week, "tasks_done")]].map(([k, v]) => (
          <div key={k as string} className="card p-4"><div className="text-xs text-zinc-500">{k}</div><div className="mt-1 text-2xl font-semibold tabular-nums">{v}</div></div>
        ))}
      </div>
      <Section title="Time active in HQ, last 28 days" action={<span className="text-xs text-zinc-500">Today {hours(today?.minutes ?? 0)}</span>}>
        <Bars rows={days} />
        <div className="mt-1 flex justify-between text-[10px] text-zinc-600"><span>{days[0]?.day.slice(5)}</span><span>Fridays and Saturdays are lighter</span><span>{today?.day.slice(5)}</span></div>
      </Section>
      <InsightsCard target={who} initial={last ? JSON.parse(JSON.stringify(last)) : null} title={self ? "Suggestions for you" : `Suggestions for ${person?.full_name.split(" ")[0]}`} />
      <Section title="Day by day">
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-xs text-zinc-500"><th className="pb-2 font-normal">Day</th><th className="pb-2 font-normal">In HQ</th><th className="pb-2 font-normal">Researched</th><th className="pb-2 font-normal">Emails</th><th className="pb-2 font-normal">Replies</th><th className="pb-2 font-normal">Tasks</th><th className="pb-2 font-normal">Messages</th></tr></thead>
            <tbody className="divide-y divide-line">
              {[...days].reverse().filter((d, i) => i < 14).map((d) => (
                <tr key={d.day} className={d.minutes ? "" : "text-zinc-600"}>
                  <td className="py-2">{new Date(d.day + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</td>
                  <td className="tabular-nums">{d.minutes ? hours(d.minutes) : "-"}</td><td className="tabular-nums">{d.researched}</td><td className="tabular-nums">{d.emails}</td><td className="tabular-nums">{d.replies}</td><td className="tabular-nums">{d.tasks_done}</td><td className="tabular-nums">{d.messages}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <p className="flex items-start gap-2 text-xs leading-5 text-zinc-500"><Info size={14} className="mt-0.5 shrink-0" /> Minutes count only while an HQ tab is open, on screen and used in the last 3 minutes. HQ records nothing outside itself: no other apps, websites, files, location or screen. Time in HQ isn't the same as effort; what you move forward matters more.</p>
    </div>
  );
}

function Switcher({ who, team, me }: { who: string; team: { user_id: string; full_name: string; color: string; avatar_v: string | null }[]; me: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Link href="/activity?who=team" className={`chip py-1.5 ${who === "team" ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>Team</Link>
      {team.map((t) => <Link key={t.user_id} href={`/activity?who=${t.user_id}`} title={t.full_name} className={`rounded-full ${who === t.user_id ? "ring-2 ring-citron" : "opacity-70 hover:opacity-100"}`}><Avatar name={t.full_name} color={t.color} id={t.user_id} v={t.avatar_v} size={28} /></Link>)}
      {who !== me && <Link href="/activity" className="chip border border-zinc-700 py-1.5 text-zinc-400">Mine</Link>}
    </div>
  );
}
