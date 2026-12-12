import Link from "next/link";
import { getMe } from "@/lib/me";
import { q } from "@/lib/db";
import { taskScope } from "@/lib/data";
import { addEvent } from "@/app/actions";
import { PageHead, Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
const fmtDay = (d: Date) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Cairo" }).format(d);
const fmtTime = (d: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" }).format(d);

export default async function Calendar() {
  const me = await getMe();
  const [events, tasks, follow] = await Promise.all([
    q(`select ev.*, p.company, m.full_name owner from events ev left join prospects p on p.id = ev.prospect_id left join members m on m.user_id = ev.owner_id
       where ev.starts_at > now() - interval '1 day' and ev.starts_at < now() + interval '45 days' order by ev.starts_at`),
    q(`select t.id, t.title, t.due_at, t.prospect_id from tasks t where ${taskScope(me)} and t.status <> 'done' and t.due_at between now() - interval '1 day' and now() + interval '45 days'`),
    q(`select e.id, e.scheduled_at, e.step, p.company, p.id pid from emails e join prospects p on p.id = e.prospect_id where e.status = 'scheduled' and e.scheduled_at < now() + interval '45 days' ${me.role === "member" ? "and e.sender_id = $1" : ""}`, me.role === "member" ? [me.user_id] : []),
  ]);
  type Item = { at: Date; kind: string; title: string; href?: string; sub?: string };
  const items: Item[] = [
    ...events.map((e) => ({ at: new Date(e.starts_at), kind: e.kind, title: e.title, href: e.prospect_id ? `/prospects/${e.prospect_id}` : undefined, sub: [e.location, e.owner].filter(Boolean).join(" · ") })),
    ...tasks.map((t) => ({ at: new Date(t.due_at), kind: "task", title: t.title, href: t.prospect_id ? `/prospects/${t.prospect_id}` : "/tasks" })),
    ...follow.map((f) => ({ at: new Date(f.scheduled_at), kind: "follow-up", title: `Follow-up #${f.step} to ${f.company}`, href: `/prospects/${f.pid}` })),
  ].sort((a, b) => +a.at - +b.at);
  const byDay = new Map<string, Item[]>();
  items.forEach((i) => { const k = fmtDay(i.at); byDay.set(k, [...(byDay.get(k) ?? []), i]); });
  const tone: Record<string, string> = { meeting: "bg-orange-400", call: "bg-sky-400", deadline: "bg-rose-400", task: "bg-zinc-400", "follow-up": "bg-violet-400" };

  return (
    <div>
      <PageHead title="Calendar" sub="Meetings, deadlines, task due dates and queued follow-ups for the next 45 days." />
      <form action={addEvent} className="card mb-5 grid gap-2 p-3 md:grid-cols-6">
        <input name="title" placeholder="Meeting, call or deadline" className="input md:col-span-2" required />
        <select name="kind" className="input"><option value="meeting">Meeting</option><option value="call">Call</option><option value="deadline">Deadline</option></select>
        <input type="datetime-local" name="starts_at" className="input" required />
        <input name="location" placeholder="Link or place" className="input" />
        <button className="btn-primary">Add</button>
      </form>
      {byDay.size === 0 ? <Empty>Nothing scheduled.</Empty> : [...byDay.entries()].map(([d, list]) => (
        <div key={d} className="mb-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">{d}</h2>
          <div className="card divide-y divide-line">
            {list.map((i, n) => {
              const body = (<div className="flex items-center gap-3 px-4 py-3"><span className="w-12 text-xs tabular-nums text-zinc-400">{fmtTime(i.at)}</span><span className={`h-2 w-2 rounded-full ${tone[i.kind] ?? "bg-brand"}`} /><div className="min-w-0"><div className="truncate text-sm">{i.title}</div>{i.sub && <div className="truncate text-[11px] text-zinc-500">{i.sub}</div>}</div></div>);
              return i.href ? <Link key={n} href={i.href} className="block hover:bg-white/[.03]">{body}</Link> : <div key={n}>{body}</div>;
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
