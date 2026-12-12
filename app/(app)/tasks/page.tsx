import { getMe, isLead } from "@/lib/me";
import { q } from "@/lib/db";
import { members, taskScope } from "@/lib/data";
import { PageHead } from "@/components/ui";
import { TaskBoard, type BoardTask } from "@/components/task-board";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tasks · Standouta HQ" };

export default async function Tasks({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const me = await getMe();
  const sp = await searchParams;
  const lead = isLead(me.role);
  const [tasks, team] = await Promise.all([
    q<BoardTask>(`select t.id, t.title, t.notes, t.status, t.priority, t.due_at, t.labels, t.checklist, t.links, t.assignee_id, m.full_name assignee, m.color, left(md5(m.avatar), 8) avatar_v,
         t.prospect_id, p.company, t.client_id, c.name client, pr.name project, t.created_by, t.is_private, t.estimate_hours, t.done_at,
         (select count(*) from task_comments tc where tc.task_id = t.id)::int comments
       from tasks t left join prospects p on p.id = t.prospect_id left join clients c on c.id = t.client_id left join projects pr on pr.id = t.project_id left join members m on m.user_id = t.assignee_id
       where ${taskScope(me)} ${lead ? "" : `and t.assignee_id = '${me.user_id.replace(/'/g, "")}'`} and (t.status <> 'done' or t.done_at > now() - interval '14 days')
       order by t.priority, t.due_at nulls last, t.created_at`),
    members(),
  ]);
  return (
    <div>
      <PageHead title="Tasks" sub={lead ? "Plan the work, hand it out and see where each piece stands. Drag a card to move it." : "What Amir and Nouran gave you. Move a card along as you go, and send it for review when it's ready."} />
      <TaskBoard tasks={JSON.parse(JSON.stringify(tasks))} team={team.map((t) => ({ user_id: t.user_id, full_name: t.full_name, color: t.color, avatar_v: t.avatar_v }))}
        me={{ id: me.user_id, lead, owner: me.role === "owner" }} openId={sp.open && /^[0-9a-f-]{36}$/.test(sp.open) ? sp.open : null} />
    </div>
  );
}
