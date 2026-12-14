import { AppNudge } from "@/components/pwa";
import Link from "next/link";
import { Flame, Trophy, Mail, Repeat2, CalendarClock, ArrowRight, Star } from "lucide-react";
import { getMe } from "@/lib/me";
import { q, one } from "@/lib/db";
import { leaderboard, settings, streaks, taskScope, emailScope, MONTH_START, heroCount } from "@/lib/data";
import { STAGES, OUT_OF_FUNNEL, type Stage } from "@/lib/types";
import { Ring, Section, Avatar, Bar, Empty, StageBadge } from "@/components/ui";
import { ago, dayTime, money } from "@/lib/format";
import { TaskCheck } from "@/components/task-check";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await getMe();
  const [cfg, board, st, hero, funnel, tasks, replies, upcoming, events] = await Promise.all([
    settings(), leaderboard(), streaks(), heroCount(),
    q<{ stage: Stage; n: number }>("select stage, count(*)::int n from prospects where do_not_contact is null group by stage"),
    q(`select t.*, p.company from tasks t left join prospects p on p.id = t.prospect_id where ${taskScope(me)} and t.status <> 'done' and t.assignee_id = $1 order by t.due_at nulls last, t.priority limit 6`, [me.user_id]),
    q(`select e.*, p.company from emails e join prospects p on p.id = e.prospect_id where e.direction = 'in' and ${emailScope(me)} order by e.sent_at desc limit 5`),
    q(`select e.id, e.scheduled_at, e.step, p.company, p.id pid from emails e join prospects p on p.id = e.prospect_id where e.status = 'scheduled' and ${emailScope(me)} ${me.role === "member" ? "" : ""} order by e.scheduled_at limit 5`),
    q(`select ev.*, p.company from events ev left join prospects p on p.id = ev.prospect_id where ev.starts_at > now() - interval '1 hour' order by ev.starts_at limit 4`),
  ]);
  const teamContacted = board.reduce((a, b) => a + b.contacted, 0);
  const mine = board.find((b) => b.user_id === me.user_id);
  const totalOpen = funnel.filter((f) => !OUT_OF_FUNNEL.includes(f.stage)).reduce((a, b) => a + b.n, 0); // invalid and no-need companies were never in the funnel
  const quarter = await one(`select k.*, coalesce((select sum(amount) from money_entries m where m.kind='revenue' and extract(quarter from m.occurred_on)=k.quarter and extract(year from m.occurred_on)=k.year),0) revenue
      from kpi_quarters k where k.year = extract(year from now()) and k.quarter = extract(quarter from now())`);
  const hour = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hour12: false, timeZone: "Africa/Cairo" }).format(new Date()));
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-zinc-400">{new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Cairo" }).format(new Date())}</p>
          <h1 className="h1">{hello}, {me.full_name.split(" ")[0]}</h1>
        </div>
        <Link href="/prospects?view=mine" className="btn-primary">Open my prospects <ArrowRight size={16} /></Link>
      </div>
      <AppNudge />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card flex items-center gap-5 p-5">
          <Ring value={teamContacted} max={cfg.targets.team_contacts_per_month} label="team reached" sub="this month" />
          <div className="space-y-1 text-sm">
            <div className="font-medium">Team target</div>
            <p className="muted">{Math.max(0, cfg.targets.team_contacts_per_month - teamContacted)} companies to go this month.</p>
          </div>
        </div>
        {me.role !== "owner" && mine ? (
          <div className="card flex items-center gap-5 p-5">
            <Ring value={mine.contacted} max={me.monthly_contact_target} label="you reached" />
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-1.5 font-medium"><Flame size={15} className="text-orange-400" /> {st[me.user_id] ?? 0}-day streak</div>
              <p className="muted">{mine.points} points this month.</p>
            </div>
          </div>
        ) : (
          <div className="card p-5">
            <div className="mb-2 text-sm font-medium">Pipeline</div>
            <div className="text-3xl font-semibold tabular-nums">{totalOpen}</div>
            <p className="muted">companies in the funnel</p>
          </div>
        )}
        <div className="card flex items-center gap-5 p-5">
          <Ring value={hero?.n ?? 0} max={cfg.targets.hero_proposals_per_month} label="hero picks" />
          <div className="space-y-1 text-sm">
            <div className="flex items-center gap-1.5 font-medium"><Star size={15} className="text-amber-300" /> Hand-picked five</div>
            <p className="muted">Companies we'd love to work with, with a custom concept.</p>
          </div>
        </div>
      </div>

      <Section title="Funnel" action={<Link href="/prospects?view=board" className="text-xs text-zinc-400 hover:text-mineral">Board view</Link>}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-12">
          {STAGES.map((s) => {
            const n = funnel.find((f) => f.stage === s.key)?.n ?? 0;
            return (
              <Link key={s.key} href={`/prospects?stage=${s.key}`} className="rounded-xl border border-line bg-ink p-3 transition hover:border-brand/50">
                <div className="text-xl font-semibold tabular-nums">{n}</div>
                <div className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] ${s.tone}`}>{s.label}</div>
              </Link>
            );
          })}
        </div>
      </Section>

      <div className="grid gap-4 lg:grid-cols-5">
        <Section title="Leaderboard · this month" className="lg:col-span-3" action={<Trophy size={16} className="text-amber-300" />}>
          {board.length === 0 ? <Empty>Invite the team to start the race.</Empty> : (
            <div className="space-y-3">
              {board.map((b, i) => (
                <div key={b.user_id} className="flex items-center gap-3">
                  <span className={`w-5 text-center text-sm font-semibold ${i === 0 ? "text-amber-300" : "text-zinc-500"}`}>{i + 1}</span>
                  <Avatar name={b.full_name} color={b.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate font-medium">{b.full_name}</span>
                      <span className="tabular-nums text-zinc-300">{b.points} pts</span>
                    </div>
                    <Bar value={b.contacted} max={b.monthly_contact_target} color={b.color} />
                    <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-zinc-500">
                      <span>{b.contacted}/{b.monthly_contact_target} reached</span><span>{b.replies} replies</span><span>{b.meetings} meetings</span><span>{b.proposals} proposals</span><span>{b.wins} won</span>
                      {(st[b.user_id] ?? 0) >= 3 && <span className="text-orange-300">{st[b.user_id]}-day streak</span>}
                    </div>
                  </div>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-zinc-500">Points: research {cfg.points.researched ?? 0}, email {cfg.points.email_sent ?? 0}, reply {cfg.points.reply ?? 0}, meeting {cfg.points.meeting ?? 0}, proposal {cfg.points.proposal ?? 0}, win {cfg.points.won ?? 0}.</p>
            </div>
          )}
        </Section>

        <Section title="My tasks" className="lg:col-span-2" action={<Link href="/tasks" className="text-xs text-zinc-400 hover:text-mineral">All tasks</Link>}>
          {tasks.length === 0 ? <Empty>Nothing open. Nice.</Empty> : (
            <ul className="space-y-1">
              {tasks.map((t) => (
                <li key={t.id} className="flex items-start gap-2 rounded-lg px-1 py-1.5">
                  <TaskCheck id={t.id} done={false} />
                  <div className="min-w-0 text-sm">
                    <div className="truncate">{t.title}</div>
                    <div className="text-[11px] text-zinc-500">{t.company ? `${t.company} · ` : ""}{t.due_at ? dayTime(t.due_at) : "No date"}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Section title="Latest replies" action={<Mail size={15} className="text-zinc-500" />}>
          {replies.length === 0 ? <Empty>No replies yet.</Empty> : replies.map((r) => (
            <Link key={r.id} href={`/prospects/${r.prospect_id}`} className="block rounded-lg px-2 py-2 hover:bg-white/[.03]">
              <div className="flex justify-between text-sm"><span className="font-medium">{r.company}</span><span className="text-[11px] text-zinc-500">{ago(r.sent_at)}</span></div>
              <div className="truncate text-xs text-zinc-400">{r.subject}</div>
            </Link>
          ))}
        </Section>
        <Section title="Follow-ups queued" action={<Repeat2 size={15} className="text-zinc-500" />}>
          {upcoming.length === 0 ? <Empty>No follow-ups waiting.</Empty> : upcoming.map((u) => (
            <Link key={u.id} href={`/prospects/${u.pid}`} className="flex justify-between rounded-lg px-2 py-2 text-sm hover:bg-white/[.03]">
              <span className="truncate">{u.company} <span className="text-zinc-500">#{u.step}</span></span><span className="shrink-0 text-[11px] text-zinc-500">{dayTime(u.scheduled_at)}</span>
            </Link>
          ))}
        </Section>
        <Section title="Coming up" action={<CalendarClock size={15} className="text-zinc-500" />}>
          {events.length === 0 ? <Empty>No meetings booked.</Empty> : events.map((e) => (
            <div key={e.id} className="rounded-lg px-2 py-2 text-sm">
              <div className="font-medium">{e.title}</div>
              <div className="text-[11px] text-zinc-500">{dayTime(e.starts_at)}{e.company ? ` · ${e.company}` : ""}</div>
            </div>
          ))}
        </Section>
      </div>

      {quarter && (
        <Section title={`Q${quarter.quarter} ${quarter.year} revenue`} action={<Link href="/money" className="text-xs text-zinc-400 hover:text-mineral">Money & KPIs</Link>}>
          <div className="mb-2 flex items-baseline justify-between text-sm"><span className="text-2xl font-semibold">{money(quarter.revenue, quarter.currency)}</span><span className="muted">of {money(quarter.revenue_target, quarter.currency)}</span></div>
          <Bar value={Number(quarter.revenue)} max={Number(quarter.revenue_target)} />
        </Section>
      )}
    </div>
  );
}
