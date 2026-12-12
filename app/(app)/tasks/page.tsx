import Link from "next/link";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members, taskScope } from "@/lib/data";
import { addTask } from "@/app/actions";
import { PageHead, Avatar, Empty } from "@/components/ui";
import { TaskCheck } from "@/components/task-check";
import { TaskStatus } from "@/components/task-status";
import { dayTime } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ who?: string; show?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const who = sp.who ?? (isLead(me.role) ? "all" : me.user_id);
  const args: unknown[] = [];
  let filter = "";
  if (who !== "all") { args.push(who); filter = ` and t.assignee_id = $1`; }
  const [tasks, team] = await Promise.all([
    q(`select t.*, p.company, pr.name project, m.full_name assignee, m.color from tasks t
       left join prospects p on p.id = t.prospect_id left join projects pr on pr.id = t.project_id left join members m on m.user_id = t.assignee_id
       where ${taskScope(me)} ${filter} ${sp.show === "done" ? "and t.status = 'done' and t.done_at > now() - interval '30 days'" : "and t.status <> 'done'"}
       order by t.due_at nulls last, t.priority, t.created_at`, args),
    members(),
  ]);
  const now = Date.now();
  const groups = [
    { label: "Overdue", items: tasks.filter((t) => t.due_at && new Date(t.due_at).getTime() < now && t.status !== "done") },
    { label: "In progress", items: tasks.filter((t) => t.status === "doing" && !(t.due_at && new Date(t.due_at).getTime() < now)) },
    { label: "To do", items: tasks.filter((t) => t.status === "todo" && !(t.due_at && new Date(t.due_at).getTime() < now)) },
    { label: "Done in the last 30 days", items: tasks.filter((t) => t.status === "done") },
  ].filter((g) => g.items.length);
  const link = (patch: Record<string, string | undefined>) => `/tasks?${new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <div>
      <PageHead title="Tasks" sub="Everything the team owes, in one list." />
      <form action={addTask} className="card mb-4 grid gap-2 p-3 md:grid-cols-6">
        <input name="title" placeholder="What needs doing?" className="input md:col-span-2" required />
        {isLead(me.role) ? (
          <select name="assignee_id" defaultValue={me.user_id} className="input">{team.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}</select>
        ) : <input type="hidden" name="assignee_id" value={me.user_id} />}
        <input type="datetime-local" name="due_at" className="input" />
        <select name="priority" defaultValue="2" className="input"><option value="1">High</option><option value="2">Normal</option><option value="3">Low</option></select>
        <button className="btn-primary">Add task</button>
        {me.role === "owner" && <label className="flex items-center gap-2 text-xs text-zinc-400 md:col-span-6"><input type="checkbox" name="is_private" className="accent-brand" /> Private (only I can see it)</label>}
      </form>
      <div className="mb-4 flex gap-2 overflow-x-auto">
        {isLead(me.role) && <Link href={link({ who: "all" })} className={`chip shrink-0 py-1.5 ${who === "all" ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>Everyone</Link>}
        {(isLead(me.role) ? team : team.filter((t) => t.user_id === me.user_id)).map((t) => (
          <Link key={t.user_id} href={link({ who: t.user_id })} className={`chip shrink-0 py-1.5 ${who === t.user_id ? "bg-mineral text-[#20211f]" : "border border-zinc-700 text-zinc-400"}`}>{t.user_id === me.user_id ? "Me" : t.full_name.split(" ")[0]}</Link>
        ))}
        <Link href={link({ show: sp.show === "done" ? undefined : "done" })} className="chip shrink-0 bg-raised py-1.5 text-zinc-400">{sp.show === "done" ? "Open tasks" : "Done"}</Link>
      </div>
      {groups.length === 0 ? <Empty>No tasks here.</Empty> : groups.map((g) => (
        <div key={g.label} className="mb-5">
          <h2 className={`mb-2 text-xs font-semibold uppercase tracking-wide ${g.label === "Overdue" ? "text-rose-300" : "text-zinc-500"}`}>{g.label} · {g.items.length}</h2>
          <div className="card divide-y divide-line">
            {g.items.map((t) => (
              <div key={t.id} className="flex items-start gap-3 px-4 py-3">
                <TaskCheck id={t.id} done={t.status === "done"} />
                <div className="min-w-0 flex-1">
                  <div className={`text-sm ${t.status === "done" ? "text-zinc-500 line-through" : ""}`}>{t.priority === 1 && <span className="mr-1 text-rose-300">!</span>}{t.title}{t.is_private && <span className="ml-2 text-[10px] text-zinc-500">private</span>}</div>
                  <div className="text-[11px] text-zinc-500">
                    {t.company && <Link href={`/prospects/${t.prospect_id}`} className="hover:text-mineral">{t.company} · </Link>}
                    {t.project && <span>{t.project} · </span>}
                    {t.due_at ? dayTime(t.due_at) : "No date"}
                  </div>
                </div>
                {t.status !== "done" && <TaskStatus id={t.id} status={t.status} />}
                <Avatar name={t.assignee ?? "?"} color={t.color} size={24} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
