import Link from "next/link";
import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members, taskScope } from "@/lib/data";
import { addProject, addTask } from "@/app/actions";
import { PageHead, Section, Avatar, Empty } from "@/components/ui";
import { TaskCheck } from "@/components/task-check";
import { ProjectStatus } from "@/components/project-status";
import { SERVICES } from "@/lib/types";
import { money, day } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function Clients() {
  const me = await getMe();
  const [projects, clients, team, tasks] = await Promise.all([
    q(`select pr.*, p.company, m.full_name am, m.color am_color from projects pr left join prospects p on p.id = pr.prospect_id left join members m on m.user_id = pr.account_manager_id order by pr.status, pr.due_on nulls last`),
    q(`select id, company from prospects where stage = 'won' order by company`),
    members(),
    q(`select t.*, m.full_name, m.color from tasks t left join members m on m.user_id = t.assignee_id where t.project_id is not null and ${taskScope(me)} order by t.status = 'done', t.due_at nulls last`),
  ]);
  return (
    <div>
      <PageHead title="Clients & projects" sub="Won deals become projects. Shahd runs the client side, Osama the social and ads work, Amir the build." />
      {isLead(me.role) && (
        <details className="card mb-5 p-4"><summary className="cursor-pointer text-sm font-medium text-brand">Start a project</summary>
          <form action={addProject} className="mt-3 grid gap-2 md:grid-cols-3">
            <input name="name" placeholder="Project name" className="input" required />
            <select name="prospect_id" className="input"><option value="">Client (won deals)</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.company}</option>)}</select>
            <select name="account_manager_id" className="input"><option value="">Account manager</option>{team.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name}</option>)}</select>
            <input type="date" name="starts_on" className="input" /><input type="date" name="due_on" className="input" />
            <div className="flex gap-2"><input name="value" type="number" placeholder="Value" className="input" /><select name="currency" className="input w-24"><option>SAR</option><option>EGP</option><option>USD</option></select></div>
            <div className="flex flex-wrap gap-1.5 md:col-span-3">{SERVICES.map((s) => <label key={s} className="chip cursor-pointer bg-raised py-1.5 text-zinc-300"><input type="checkbox" name="services" value={s} className="accent-brand" /> {s}</label>)}</div>
            <button className="btn-primary md:col-span-3">Create project</button>
          </form>
        </details>
      )}
      {projects.length === 0 ? <Empty>No projects yet. Win a deal and start one here.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects.map((p) => {
            const list = tasks.filter((t) => t.project_id === p.id);
            const done = list.filter((t) => t.status === "done").length;
            return (
              <Section key={p.id} title={p.name} action={<ProjectStatus id={p.id} status={p.status} />}>
                <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-zinc-400">
                  {p.company && <Link href={`/prospects/${p.prospect_id}`} className="hover:text-mineral">{p.company}</Link>}
                  {p.am && <span className="inline-flex items-center gap-1"><Avatar name={p.am} color={p.am_color} size={18} /> {p.am}</span>}
                  {p.due_on && <span>Due {day(p.due_on)}</span>}
                  {p.value && <span>{money(p.value, p.currency)}</span>}
                  <span>{done}/{list.length} deliverables</span>
                </div>
                <div className="mb-2 flex flex-wrap gap-1">{(p.services ?? []).map((s: string) => <span key={s} className="chip border border-zinc-700 text-zinc-400">{s}</span>)}</div>
                {list.map((t) => <div key={t.id} className="flex items-start gap-2 py-1 text-sm"><TaskCheck id={t.id} done={t.status === "done"} /><span className={`flex-1 ${t.status === "done" ? "text-zinc-500 line-through" : ""}`}>{t.title}</span>{t.full_name && <Avatar name={t.full_name} color={t.color} size={20} />}</div>)}
                <form action={addTask} className="mt-2 flex gap-2">
                  <input type="hidden" name="project_id" value={p.id} />
                  <input name="title" placeholder="Add a deliverable" className="input" required />
                  {isLead(me.role) && <select name="assignee_id" className="input w-28">{team.map((t) => <option key={t.user_id} value={t.user_id}>{t.full_name.split(" ")[0]}</option>)}</select>}
                  <input type="date" name="due_at" className="input w-36" />
                  <button className="btn-soft">Add</button>
                </form>
              </Section>
            );
          })}
        </div>
      )}
    </div>
  );
}
