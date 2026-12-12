"use server";
import { revalidatePath } from "next/cache";
import { getMe, isLead, type Me } from "@/lib/me";
import { q, one } from "@/lib/db";
import { notify } from "@/lib/push";
import { planTask, summariseChat, draftBrief, activityInsights } from "@/lib/ai";
import { taskScope } from "@/lib/data";
import { clientContext } from "@/lib/biz";

const clean = (v: unknown, max = 4000) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const first = (n: string) => n.split(" ")[0];
const UUID = /^[0-9a-f-]{36}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const aiError = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /api_key|isn't connected/i.test(m) ? "Claude isn't connected yet. Amir can add the key on Connections." : m.slice(0, 200);
};

// =====================================================================
// Tasks. Only Amir and Nouran create or reshape tasks; whoever a task is
// given to moves it along, ticks its steps and comments.
// =====================================================================
export type ChecklistItem = { text: string; done: boolean };
export type TaskInput = {
  title: string; notes?: string | null; assignee_id?: string | null; due_at?: string | null; priority?: number;
  labels?: string[]; checklist?: ChecklistItem[]; links?: string[]; prospect_id?: string | null; client_id?: string | null;
  project_id?: string | null; estimate_hours?: number | null; is_private?: boolean; status?: string;
};
const STATUSES = ["todo", "doing", "review", "done"] as const;
type Status = (typeof STATUSES)[number];

function tidyTask(t: TaskInput) {
  const checklist = (t.checklist ?? []).filter((c) => c && typeof c.text === "string" && c.text.trim()).slice(0, 40).map((c) => ({ text: c.text.trim().slice(0, 300), done: !!c.done }));
  const labels = [...new Set((t.labels ?? []).map((l) => String(l).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 8);
  const links = (t.links ?? []).map((l) => String(l).trim()).filter((l) => /^https?:\/\/\S+$/i.test(l)).slice(0, 10);
  const pr = Math.min(4, Math.max(1, Math.round(Number(t.priority ?? 3)) || 3));
  const est = t.estimate_hours == null || t.estimate_hours === ("" as unknown) ? null : Math.max(0, Math.min(200, Number(t.estimate_hours) || 0));
  return { checklist, labels, links, pr, est };
}

async function taskFor(me: Me, id: string) {
  const t = await one<{ id: string; title: string; assignee_id: string | null; created_by: string | null; is_private: boolean; status: Status; checklist: ChecklistItem[] }>(
    `select id, title, assignee_id, created_by, is_private, status, checklist from tasks t where id = $1 and ${taskScope(me)}`, [id]);
  if (!t) throw new Error("That task isn't available to you.");
  return t;
}
const touchTasks = () => { revalidatePath("/tasks"); revalidatePath("/"); };

export async function createTask(input: TaskInput) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran add tasks.");
  const title = clean(input.title, 200);
  if (!title) throw new Error("Give the task a title.");
  const { checklist, labels, links, pr, est } = tidyTask(input);
  const assignee = clean(input.assignee_id) ?? me.user_id;
  const r = await one<{ id: string }>(`insert into tasks (title, notes, assignee_id, due_at, prospect_id, client_id, project_id, priority, is_private, created_by, checklist, labels, links, estimate_hours)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
    [title, clean(input.notes), assignee, input.due_at ? new Date(input.due_at) : null, isUuid(input.prospect_id) ? input.prospect_id : null,
     isUuid(input.client_id) ? input.client_id : null, isUuid(input.project_id) ? input.project_id : null, pr,
     me.role === "owner" && !!input.is_private, me.user_id, JSON.stringify(checklist), labels, links, est]);
  if (assignee !== me.user_id) await notify([assignee], "tasks", { title: `New task from ${first(me.full_name)}`, body: title, url: `/tasks?open=${r!.id}` });
  touchTasks();
  if (isUuid(input.prospect_id)) revalidatePath(`/prospects/${input.prospect_id}`);
  return r!.id;
}

export async function updateTask(id: string, input: TaskInput) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran change a task's details.");
  const before = await taskFor(me, id);
  const title = clean(input.title, 200);
  if (!title) throw new Error("Give the task a title.");
  const { checklist, labels, links, pr, est } = tidyTask(input);
  const assignee = clean(input.assignee_id) ?? before.assignee_id;
  await q(`update tasks set title=$2, notes=$3, assignee_id=$4, due_at=$5, priority=$6, checklist=$7, labels=$8, links=$9, estimate_hours=$10,
           prospect_id=$11, client_id=$12, is_private = case when $13 then $14 else is_private end where id=$1`,
    [id, title, clean(input.notes), assignee, input.due_at ? new Date(input.due_at) : null, pr, JSON.stringify(checklist), labels, links, est,
     isUuid(input.prospect_id) ? input.prospect_id : null, isUuid(input.client_id) ? input.client_id : null, me.role === "owner", !!input.is_private]);
  if (assignee && assignee !== before.assignee_id && assignee !== me.user_id)
    await notify([assignee], "tasks", { title: `${first(me.full_name)} gave you a task`, body: title, url: `/tasks?open=${id}` });
  touchTasks();
}

export async function moveTask(id: string, status: Status) {
  const me = await getMe();
  if (!STATUSES.includes(status)) throw new Error("Unknown status");
  const t = await taskFor(me, id);
  if (!isLead(me.role) && t.assignee_id !== me.user_id) throw new Error("Only the person doing this task can move it.");
  await q(`update tasks set status=$2, done_at = case when $2='done' then now() else null end,
           started_at = case when $2='doing' and started_at is null then now() else started_at end where id=$1`, [id, status]);
  if (status === "review" && t.created_by && t.created_by !== me.user_id)
    await notify([t.created_by], "tasks", { title: `${first(me.full_name)} finished a task for review`, body: t.title, url: `/tasks?open=${id}` });
  if (status === "done" && t.created_by && t.created_by !== me.user_id)
    await notify([t.created_by], "tasks", { title: `${first(me.full_name)} completed a task`, body: t.title, url: `/tasks?open=${id}` });
  await q("insert into activities (actor_id, kind, meta) values ($1, 'task_status', $2)", [me.user_id, { task_id: id, status }]);
  touchTasks();
}

/** Tick or untick one step. Whoever does the task can do this; only leads reword or add steps (through updateTask). */
export async function toggleStep(id: string, index: number, done: boolean) {
  const me = await getMe();
  const t = await taskFor(me, id);
  if (!isLead(me.role) && t.assignee_id !== me.user_id) throw new Error("Only the person doing this task can tick its steps.");
  const list = Array.isArray(t.checklist) ? t.checklist : [];
  if (!list[index]) return;
  list[index] = { ...list[index], done };
  await q("update tasks set checklist = $2, status = case when status = 'todo' then 'doing' else status end, started_at = coalesce(started_at, now()) where id = $1", [id, JSON.stringify(list)]);
  touchTasks();
}

export async function deleteTask(id: string) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran remove tasks.");
  await taskFor(me, id);
  await q("delete from tasks where id = $1", [id]);
  touchTasks();
}

export async function addTaskComment(id: string, body: string) {
  const me = await getMe();
  const t = await taskFor(me, id);
  const text = clean(body, 4000);
  if (!text) return;
  await q("insert into task_comments (task_id, author_id, body) values ($1,$2,$3)", [id, me.user_id, text]);
  const mentioned = await mentionIds(text);
  await notify([t.assignee_id, t.created_by, ...mentioned].filter((u) => u !== me.user_id), "tasks",
    { title: `${first(me.full_name)} on "${t.title.slice(0, 50)}"`, body: text.slice(0, 140), url: `/tasks?open=${id}` });
  revalidatePath("/tasks");
}

export async function loadTask(id: string) {
  const me = await getMe();
  await taskFor(me, id);
  const [task, comments] = await Promise.all([
    one(`select t.*, p.company, c.name client, pr.name project, a.full_name assignee, a.color assignee_color, b.full_name creator
         from tasks t left join prospects p on p.id = t.prospect_id left join clients c on c.id = t.client_id left join projects pr on pr.id = t.project_id
         left join members a on a.user_id = t.assignee_id left join members b on b.user_id = t.created_by where t.id = $1`, [id]),
    q(`select tc.id, tc.body, tc.created_at, tc.author_id, m.full_name author, m.color from task_comments tc left join members m on m.user_id = tc.author_id where tc.task_id = $1 order by tc.created_at`, [id]),
  ]);
  return JSON.parse(JSON.stringify({ task, comments }));
}

/** Claude turns a rough line into a clear task with steps. Leads only, and nothing is saved until they press Save. */
export async function aiPlanTask(o: { title: string; notes?: string | null; assignee?: string | null; prospect_id?: string | null }) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran add tasks.");
  if (!clean(o.title)) return { error: "Write a rough line first." };
  let context: string | null = null;
  if (isUuid(o.prospect_id)) {
    const p = await one<{ company: string; stage: string; city: string | null; industry: string | null }>("select company, stage, city, industry from prospects where id = $1", [o.prospect_id]);
    if (p) context = `Prospect ${p.company} (${[p.industry, p.city].filter(Boolean).join(", ")}), stage ${p.stage}`;
  }
  try { return { plan: await planTask({ title: o.title, notes: o.notes, assignee: o.assignee, context }) }; }
  catch (e) { return { error: aiError(e) }; }
}

// =====================================================================
// Chat. #general for everyone, a private thread for each pair of people,
// and one thread per ticket. Everyone can read #general and tickets.
// =====================================================================
const dmKey = (a: string, b: string) => `dm:${[a, b].sort().join(":")}`;

async function canRead(me: Me, channel: string) {
  if (channel === "general") return true;
  if (channel.startsWith("dm:")) return channel.slice(3).split(":").includes(me.user_id);
  if (channel.startsWith("ticket:")) return isUuid(channel.slice(7)) && !!(await one("select 1 from tickets where id = $1", [channel.slice(7)]));
  return false;
}

/** People mentioned as @FirstName (or @Full Name) in a message. */
async function mentionIds(text: string) {
  if (!text.includes("@")) return [];
  const team = await q<{ user_id: string; full_name: string }>("select user_id, full_name from members where is_active");
  const low = text.toLowerCase();
  const all = /@(everyone|team|all)\b/.test(low);
  return team.filter((m) => all || low.includes(`@${m.full_name.toLowerCase()}`) || new RegExp(`@${first(m.full_name).toLowerCase()}(?![a-z])`).test(low)).map((m) => m.user_id);
}

export type ChatMsg = { id: string; channel: string; author_id: string | null; author: string | null; color: string | null; avatar_v: string | null; body: string; mentions: string[]; ref_kind: string | null; ref_id: string | null; ref_label: string | null; created_at: string; edited_at: string | null };
const MSG_SELECT = `select c.id, c.channel, c.author_id, m.full_name author, m.color, left(md5(m.avatar), 8) avatar_v, c.body, c.mentions, c.ref_kind, c.ref_id, c.created_at, c.edited_at,
  case c.ref_kind when 'prospect' then (select company from prospects where id::text = c.ref_id) when 'client' then (select name from clients where id::text = c.ref_id) when 'task' then (select title from tasks where id::text = c.ref_id) end ref_label
  from chat_messages c left join members m on m.user_id = c.author_id`;

export async function chatMessages(channel: string, after?: string | null): Promise<ChatMsg[]> {
  const me = await getMe();
  if (!(await canRead(me, channel))) throw new Error("You can't open this conversation.");
  const rows = after
    ? await q<ChatMsg>(`${MSG_SELECT} where c.channel = $1 and c.created_at > $2 order by c.created_at limit 200`, [channel, after])
    : await q<ChatMsg>(`select * from (${MSG_SELECT} where c.channel = $1 order by c.created_at desc limit 150) x order by created_at`, [channel]);
  await q("insert into chat_reads (user_id, channel, last_read_at) values ($1,$2,now()) on conflict (user_id, channel) do update set last_read_at = now()", [me.user_id, channel]);
  return JSON.parse(JSON.stringify(rows));
}

export async function sendChat(channel: string, body: string, ref?: { kind: "prospect" | "client" | "task"; id: string } | null) {
  const me = await getMe();
  if (!(await canRead(me, channel))) throw new Error("You can't post here.");
  const text = clean(body, 6000);
  if (!text) return null;
  const mentions = await mentionIds(text);
  const r = await one<{ id: string }>("insert into chat_messages (channel, author_id, body, mentions, ref_kind, ref_id) values ($1,$2,$3,$4,$5,$6) returning id",
    [channel, me.user_id, text, mentions, ref && isUuid(ref.id) ? ref.kind : null, ref && isUuid(ref.id) ? ref.id : null]);
  await q("insert into chat_reads (user_id, channel, last_read_at) values ($1,$2,now()) on conflict (user_id, channel) do update set last_read_at = now()", [me.user_id, channel]);
  let notifyIds = mentions.filter((u) => u !== me.user_id);
  let where = "#general";
  if (channel.startsWith("dm:")) { notifyIds = [...notifyIds, ...channel.slice(3).split(":").filter((u) => u !== me.user_id)]; where = "you"; }
  if (channel.startsWith("ticket:")) {
    const t = await one<{ number: number; title: string; created_by: string | null; assignee_id: string | null }>("select number, title, created_by, assignee_id from tickets where id = $1", [channel.slice(7)]);
    if (t) { notifyIds = [...notifyIds, t.created_by, t.assignee_id].filter((u): u is string => !!u && u !== me.user_id); where = `ticket #${t.number}`; }
    await q("update tickets set updated_at = now() where id = $1", [channel.slice(7)]);
  }
  if (notifyIds.length) await notify(notifyIds, "chat", { title: `${first(me.full_name)} to ${where}`, body: text.slice(0, 140), url: `/chat?c=${encodeURIComponent(channel)}`, tag: channel });
  revalidatePath("/chat", "layout");
  return r!.id;
}

export async function editChat(id: string, body: string) {
  const me = await getMe();
  const text = clean(body, 6000);
  if (!text) return;
  await q("update chat_messages set body = $3, edited_at = now(), mentions = $4 where id = $1 and author_id = $2", [id, me.user_id, text, await mentionIds(text)]);
}
export async function deleteChat(id: string) {
  const me = await getMe();
  await q(`delete from chat_messages where id = $1 and (author_id = $2 or $3)`, [id, me.user_id, me.role === "owner"]);
}

/** Unread counts for the nav and the channel list. */
export async function chatUnread() {
  const me = await getMe();
  const rows = await q<{ channel: string; n: number; mentions: number }>(
    `select c.channel, count(*)::int n, count(*) filter (where $1 = any(c.mentions))::int mentions from chat_messages c
     left join chat_reads r on r.user_id = $1 and r.channel = c.channel
     where c.author_id is distinct from $1 and c.created_at > coalesce(r.last_read_at, now() - interval '14 days')
       and (c.channel = 'general' or c.channel like 'ticket:%' and (exists (select 1 from tickets t where 'ticket:' || t.id = c.channel and $1 in (t.created_by, t.assignee_id)) or $1 = any(c.mentions))
            or c.channel like 'dm:%' and position($1 in c.channel) > 0)
     group by c.channel`, [me.user_id]);
  return rows;
}

export async function aiSummariseChat(channel: string) {
  const me = await getMe();
  if (!(await canRead(me, channel))) throw new Error("You can't open this conversation.");
  const rows = await q<{ author: string | null; body: string; created_at: string }>(
    `select * from (select m.full_name author, c.body, c.created_at from chat_messages c left join members m on m.user_id = c.author_id where c.channel = $1 order by c.created_at desc limit 120) x order by created_at`, [channel]);
  if (rows.length < 3) return { error: "There isn't enough here to summarise yet." };
  try {
    return { summary: await summariseChat(rows.map((r) => `${new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Africa/Cairo", weekday: "short", hour: "2-digit", minute: "2-digit" })} ${r.author ?? "Someone"}: ${r.body}`)) };
  } catch (e) { return { error: aiError(e) }; }
}

/** Leads turn a chat message into a task with one press. */
export async function chatToTask(messageId: string, assigneeId?: string | null) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Amir or Nouran add tasks.");
  const m = await one<{ channel: string; body: string; author_id: string | null; ref_kind: string | null; ref_id: string | null }>("select channel, body, author_id, ref_kind, ref_id from chat_messages where id = $1", [messageId]);
  if (!m || !(await canRead(me, m.channel))) throw new Error("Message not found.");
  const id = await createTask({
    title: m.body.split("\n")[0].replace(/@\S+\s?/g, "").slice(0, 120) || "Follow up on chat",
    notes: m.body, assignee_id: assigneeId ?? m.author_id ?? me.user_id, priority: 3,
    prospect_id: m.ref_kind === "prospect" ? m.ref_id : null, client_id: m.ref_kind === "client" ? m.ref_id : null,
  });
  await q("insert into chat_messages (channel, author_id, body, ref_kind, ref_id) values ($1,$2,$3,'task',$4)", [m.channel, me.user_id, "Made this a task.", id]);
  return id;
}

/** Find prospects or clients to attach to a message or ticket (members only see their own prospects). */
export async function findRefs(term: string) {
  const me = await getMe();
  const t = clean(term, 80);
  if (!t) return [];
  const own = isLead(me.role) ? "true" : "p.owner_id = $2";
  const [ps, cs] = await Promise.all([
    q<{ id: string; label: string }>(`select p.id, p.company label from prospects p where p.company ilike $1 and ${own} order by p.company limit 6`, isLead(me.role) ? [`%${t}%`] : [`%${t}%`, me.user_id]),
    q<{ id: string; label: string }>("select id, name label from clients where name ilike $1 order by name limit 4", [`%${t}%`]),
  ]);
  return [...ps.map((p) => ({ ...p, kind: "prospect" as const })), ...cs.map((c) => ({ ...c, kind: "client" as const }))];
}

// =====================================================================
// Tickets: a request, question, problem or idea with a priority, an owner
// and a due time. Anyone can open one; each has its own thread.
// =====================================================================
const KINDS = ["request", "question", "problem", "idea"];
const PRIORITIES = ["low", "normal", "high", "urgent"];
const TSTATUS = ["open", "in_progress", "blocked", "done"];

export async function createTicket(o: { title: string; body?: string | null; kind?: string; priority?: string; assignee_id?: string | null; due_at?: string | null; prospect_id?: string | null; client_id?: string | null }) {
  const me = await getMe();
  const title = clean(o.title, 200);
  if (!title) throw new Error("Give the ticket a title.");
  const pid = isUuid(o.prospect_id) ? o.prospect_id : null;
  if (pid && !isLead(me.role) && !(await one("select 1 from prospects where id = $1 and owner_id = $2", [pid, me.user_id]))) throw new Error("That prospect isn't yours.");
  const r = await one<{ id: string; number: number }>(`insert into tickets (title, body, kind, priority, created_by, assignee_id, due_at, prospect_id, client_id)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id, number`,
    [title, clean(o.body), KINDS.includes(o.kind ?? "") ? o.kind : "request", PRIORITIES.includes(o.priority ?? "") ? o.priority : "normal", me.user_id,
     clean(o.assignee_id), o.due_at ? new Date(o.due_at) : null, pid, isUuid(o.client_id) ? o.client_id : null]);
  const to = clean(o.assignee_id);
  if (to && to !== me.user_id) await notify([to], "chat", { title: `${o.priority === "urgent" ? "Urgent ticket" : "New ticket"} from ${first(me.full_name)}`, body: `#${r!.number} ${title}`, url: `/chat?c=ticket:${r!.id}` });
  else if (!to) {
    const leads = await q<{ user_id: string }>("select user_id from members where role in ('owner','manager') and is_active and user_id <> $1", [me.user_id]);
    await notify(leads.map((l) => l.user_id), "chat", { title: `New ticket from ${first(me.full_name)}`, body: `#${r!.number} ${title}`, url: `/chat?c=ticket:${r!.id}` });
  }
  revalidatePath("/chat", "layout");
  return r!.id;
}

export async function updateTicket(id: string, patch: { status?: string; priority?: string; assignee_id?: string | null; due_at?: string | null; title?: string; body?: string | null }) {
  const me = await getMe();
  const t = await one<{ number: number; title: string; created_by: string | null; assignee_id: string | null; status: string }>("select number, title, created_by, assignee_id, status from tickets where id = $1", [id]);
  if (!t) throw new Error("Ticket not found.");
  const mine = isLead(me.role) || t.created_by === me.user_id || t.assignee_id === me.user_id;
  if (!mine) throw new Error("Only the people on this ticket, Amir or Nouran can change it.");
  const sets: string[] = []; const args: unknown[] = [id];
  const add = (col: string, v: unknown) => { args.push(v); sets.push(`${col} = $${args.length}`); };
  const notes: string[] = [];
  if (patch.status && TSTATUS.includes(patch.status) && patch.status !== t.status) { add("status", patch.status); sets.push(`closed_at = ${patch.status === "done" ? "now()" : "null"}`); notes.push(`moved it to ${patch.status.replace("_", " ")}`); }
  if (patch.priority && PRIORITIES.includes(patch.priority)) { add("priority", patch.priority); notes.push(`set priority to ${patch.priority}`); }
  if (patch.assignee_id !== undefined) {
    if (!isLead(me.role) && patch.assignee_id && patch.assignee_id !== me.user_id && t.assignee_id) throw new Error("Ask Amir or Nouran to hand this ticket to someone else.");
    add("assignee_id", clean(patch.assignee_id));
    if (patch.assignee_id) { const n = await one<{ full_name: string }>("select full_name from members where user_id = $1", [patch.assignee_id]); notes.push(`gave it to ${n ? first(n.full_name) : "someone"}`); }
  }
  if (patch.due_at !== undefined) add("due_at", patch.due_at ? new Date(patch.due_at) : null);
  if (patch.title !== undefined && clean(patch.title, 200)) add("title", clean(patch.title, 200));
  if (patch.body !== undefined) add("body", clean(patch.body));
  if (!sets.length) return;
  await q(`update tickets set ${sets.join(", ")} where id = $1`, args);
  if (notes.length) await q("insert into chat_messages (channel, author_id, body) values ($1,$2,$3)", [`ticket:${id}`, me.user_id, `_${notes.join(", ")}_`]);
  const who = [t.created_by, t.assignee_id, patch.assignee_id ?? null].filter((u): u is string => !!u && u !== me.user_id);
  if (notes.length && who.length) await notify(who, "chat", { title: `Ticket #${t.number}: ${first(me.full_name)} ${notes[0]}`, body: t.title, url: `/chat?c=ticket:${id}` });
  revalidatePath("/chat", "layout");
}

// =====================================================================
// Briefs: Nouran tells Amir why a prospect deserves special effort and
// what to prepare before anyone contacts them. Amir approves, asks for
// changes or parks it.
// =====================================================================
export type BriefInput = { prospect_id: string; why_them: string; what_we_know?: string | null; plan: string; offer?: string | null; est_value?: number | null; currency?: string | null; send?: boolean };

export async function saveBrief(input: BriefInput, id?: string | null) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Nouran or Amir write briefs.");
  if (!isUuid(input.prospect_id)) throw new Error("Pick a prospect.");
  const why = clean(input.why_them, 3000), plan = clean(input.plan, 5000);
  if (!why || !plan) throw new Error("Fill in why them and the plan.");
  const status = input.send ? "sent" : "draft";
  const cur = ["SAR", "EGP", "USD", "AED"].includes(input.currency ?? "") ? input.currency : "SAR";
  const val = input.est_value ? Math.max(0, Number(input.est_value) || 0) : null;
  let briefId = id ?? null;
  if (briefId) {
    const b = await one<{ author_id: string | null; status: string }>("select author_id, status from prospect_briefs where id = $1", [briefId]);
    if (!b || (b.author_id !== me.user_id && me.role !== "owner")) throw new Error("You can only edit your own briefs.");
    await q(`update prospect_briefs set prospect_id=$2, why_them=$3, what_we_know=$4, plan=$5, offer=$6, est_value=$7, currency=$8,
             status = case when $9 = 'sent' then 'sent' else status end where id=$1`,
      [briefId, input.prospect_id, why, clean(input.what_we_know, 5000), plan, clean(input.offer, 2000), val, cur, status]);
  } else {
    const r = await one<{ id: string }>(`insert into prospect_briefs (prospect_id, author_id, why_them, what_we_know, plan, offer, est_value, currency, status)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, [input.prospect_id, me.user_id, why, clean(input.what_we_know, 5000), plan, clean(input.offer, 2000), val, cur, status]);
    briefId = r!.id;
  }
  if (input.send) {
    const p = await one<{ company: string }>("select company from prospects where id = $1", [input.prospect_id]);
    const owners = await q<{ user_id: string }>("select user_id from members where role = 'owner' and is_active and user_id <> $1", [me.user_id]);
    await notify(owners.map((o) => o.user_id), "chat", { title: `${first(me.full_name)} sent you a brief`, body: `${p?.company ?? "A prospect"}: ${why.slice(0, 110)}`, url: `/briefs?open=${briefId}` });
    await q("insert into activities (prospect_id, actor_id, kind, meta) values ($1,$2,'brief_sent',$3)", [input.prospect_id, me.user_id, { brief_id: briefId }]);
  }
  revalidatePath("/briefs"); revalidatePath(`/prospects/${input.prospect_id}`);
  return briefId;
}

export async function replyBrief(id: string, status: "approved" | "changes" | "parked", reply: string | null, makeTask?: boolean) {
  const me = await getMe();
  if (me.role !== "owner") throw new Error("Only Amir answers briefs.");
  if (!["approved", "changes", "parked"].includes(status)) throw new Error("Unknown answer");
  const b = await one<{ prospect_id: string; author_id: string | null; plan: string; company: string }>(
    "select b.prospect_id, b.author_id, b.plan, p.company from prospect_briefs b join prospects p on p.id = b.prospect_id where b.id = $1", [id]);
  if (!b) throw new Error("Brief not found.");
  await q("update prospect_briefs set status=$2, reply=$3, replied_by=$4, replied_at=now() where id=$1", [id, status, clean(reply, 3000), me.user_id]);
  const word = status === "approved" ? "approved" : status === "changes" ? "asked for changes on" : "parked";
  if (b.author_id && b.author_id !== me.user_id)
    await notify([b.author_id], "chat", { title: `Amir ${word} your brief`, body: `${b.company}${reply ? `: ${reply.slice(0, 100)}` : ""}`, url: `/briefs?open=${id}` });
  if (status === "approved" && makeTask && b.author_id) {
    const steps = b.plan.split("\n").map((l) => l.replace(/^\s*(\d+[.)]|[-*•])\s*/, "").trim()).filter(Boolean).slice(0, 12);
    await createTask({ title: `Prepare ${b.company} before first contact`, notes: reply ? `Amir: ${reply}` : null, assignee_id: b.author_id, priority: 1, prospect_id: b.prospect_id, labels: ["research", "proposal"], checklist: steps.map((text) => ({ text, done: false })) });
  }
  revalidatePath("/briefs"); revalidatePath(`/prospects/${b.prospect_id}`);
}

export async function deleteBrief(id: string) {
  const me = await getMe();
  await q("delete from prospect_briefs where id = $1 and (author_id = $2 or $3) and status in ('draft','parked','changes')", [id, me.user_id, me.role === "owner"]);
  revalidatePath("/briefs");
}

export async function aiDraftBrief(prospectId: string) {
  const me = await getMe();
  if (!isLead(me.role)) throw new Error("Only Nouran or Amir write briefs.");
  if (!isUuid(prospectId)) return { error: "Pick a prospect first." };
  const p = await one<{ company: string; stage: string; deal_value: number | null; services: string[] | null }>("select company, stage, deal_value, services from prospects where id = $1", [prospectId]);
  if (!p) return { error: "Prospect not found." };
  const [ctx, contacts] = await Promise.all([
    clientContext(null, prospectId),
    q<{ name: string; title: string | null }>("select name, title from contacts where prospect_id = $1 order by is_primary desc limit 5", [prospectId]),
  ]);
  const facts = [...ctx.filter((x) => !x.startsWith("Team note:")), `Stage: ${p.stage}`, ...(p.deal_value ? [`Deal value noted: ${p.deal_value}`] : []), ...contacts.map((c) => `Contact: ${c.name}${c.title ? `, ${c.title}` : ""}`)];
  const notes = ctx.filter((x) => x.startsWith("Team note:")).map((x) => x.slice(11));
  try {
    return { draft: await draftBrief({ company: p.company, facts, notes, services: p.services ?? [] }) };
  } catch (e) { return { error: aiError(e) }; }
}

export async function findProspects(term: string) {
  const me = await getMe();
  if (!isLead(me.role)) return [];
  const t = clean(term, 80);
  if (!t) return [];
  return q<{ id: string; company: string; city: string | null; stage: string }>("select id, company, city, stage from prospects where company ilike $1 order by company limit 8", [`%${t}%`]);
}

// =====================================================================
// Profile and onboarding
// =====================================================================
export async function saveProfile(o: { avatar?: string | null; title?: string | null; phone?: string | null; bio?: string | null; removePhoto?: boolean }) {
  const me = await getMe();
  if (o.avatar && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(o.avatar)) throw new Error("That photo didn't come through. Try another one.");
  if (o.avatar && o.avatar.length > 400_000) throw new Error("That photo is too big. Try a smaller one.");
  await q(`update members set avatar = case when $5 then null when $2::text is not null then $2 else avatar end, title = coalesce($3, title), phone = $4, bio = $6 where user_id = $1`,
    [me.user_id, o.avatar ?? null, clean(o.title, 80), clean(o.phone, 40), !!o.removePhoto, clean(o.bio, 500)]);
  revalidatePath("/", "layout");
}

export async function finishOnboarding() {
  const me = await getMe();
  await q("update members set onboarded_at = coalesce(onboarded_at, now()) where user_id = $1", [me.user_id]);
  if (me.role !== "owner") {
    const owners = await q<{ user_id: string }>("select user_id from members where role in ('owner','manager') and is_active and user_id <> $1", [me.user_id]);
    await notify(owners.map((o) => o.user_id), "chat", { title: `${first(me.full_name)} joined Standouta HQ`, body: "Say hi in #general.", url: "/chat" });
    await q("insert into chat_messages (channel, author_id, body) values ('general', $1, $2)", [me.user_id, `Hi everyone, I'm in!`]);
  }
  revalidatePath("/", "layout");
}

// =====================================================================
// Activity inside HQ. Each person sees their own; Amir and Nouran see
// the team's. Nothing outside HQ is recorded.
// =====================================================================
export type DayRow = { day: string; minutes: number; sessions: number; researched: number; emails: number; replies: number; stage_moves: number; tasks_done: number; tickets_done: number; messages: number };

export async function activityDays(userId: string, days = 28): Promise<DayRow[]> {
  const me = await getMe();
  if (userId !== me.user_id && !isLead(me.role)) throw new Error("You can see your own activity only.");
  return q<DayRow>(`
    with d as (select generate_series((now() at time zone 'Africa/Cairo')::date - ($2::int - 1), (now() at time zone 'Africa/Cairo')::date, interval '1 day')::date as day),
    a as (select (created_at at time zone 'Africa/Cairo')::date as day, kind from activities where actor_id = $1 and created_at > now() - make_interval(days => $2::int + 1))
    select to_char(d.day, 'YYYY-MM-DD') as day,
      coalesce(md.active_minutes, 0) minutes, coalesce(md.sessions, 0) sessions,
      (select count(*) from a where a.day = d.day and a.kind = 'researched')::int researched,
      (select count(*) from emails e where e.sender_id = $1 and e.status = 'sent' and e.direction = 'out' and (e.sent_at at time zone 'Africa/Cairo')::date = d.day)::int emails,
      (select count(*) from a where a.day = d.day and a.kind = 'reply')::int replies,
      (select count(*) from a where a.day = d.day and a.kind in ('call','meeting','proposal','won','assigned'))::int stage_moves,
      (select count(*) from tasks t where t.assignee_id = $1 and t.status = 'done' and (t.done_at at time zone 'Africa/Cairo')::date = d.day)::int tasks_done,
      (select count(*) from tickets t where t.assignee_id = $1 and t.status = 'done' and (t.closed_at at time zone 'Africa/Cairo')::date = d.day)::int tickets_done,
      (select count(*) from chat_messages c where c.author_id = $1 and (c.created_at at time zone 'Africa/Cairo')::date = d.day)::int messages
    from d left join member_days md on md.user_id = $1 and md.day = d.day order by d.day`, [userId, days]);
}

function summariseDays(rows: DayRow[]) {
  const sum = (k: keyof DayRow) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0);
  const half = Math.floor(rows.length / 2);
  const recent = rows.slice(half), earlier = rows.slice(0, half);
  const s2 = (rs: DayRow[], k: keyof DayRow) => rs.reduce((n, r) => n + Number(r[k] ?? 0), 0);
  return [
    `Last ${rows.length} days (Cairo time).`,
    `Active days in HQ: ${rows.filter((r) => r.minutes > 0).length}; total time active in HQ: ${Math.round(sum("minutes") / 60 * 10) / 10} hours.`,
    `Prospects researched: ${sum("researched")} (recent half ${s2(recent, "researched")}, earlier half ${s2(earlier, "researched")}).`,
    `Emails sent: ${sum("emails")} (recent ${s2(recent, "emails")}, earlier ${s2(earlier, "emails")}). Replies received: ${sum("replies")}.`,
    `Stage moves: ${sum("stage_moves")}. Tasks done: ${sum("tasks_done")}. Tickets closed: ${sum("tickets_done")}. Chat messages: ${sum("messages")}.`,
    `Day by day (date: minutes, researched, emails, replies, tasks done): ${rows.map((r) => `${r.day.slice(5)}: ${r.minutes}m ${r.researched}r ${r.emails}e ${r.replies}re ${r.tasks_done}t`).join("; ")}`,
  ].join("\n");
}

export async function aiActivityInsights(target: string | "team") {
  const me = await getMe();
  if (target === "team" ? !isLead(me.role) : target !== me.user_id && !isLead(me.role)) throw new Error("You can see your own activity only.");
  try {
    let data: string; let who: string;
    if (target === "team") {
      const team = await q<{ user_id: string; full_name: string; role: string; monthly_contact_target: number }>("select user_id, full_name, role, monthly_contact_target from members where is_active and role <> 'owner'");
      const parts = await Promise.all(team.map(async (m) => `## ${m.full_name} (${m.role}, target ${m.monthly_contact_target} contacts a month)\n${summariseDays(await activityDays(m.user_id, 14))}`));
      const open = await one<{ tasks: number; overdue: number; tickets: number; pool: number }>(`select (select count(*) from tasks where status <> 'done')::int tasks, (select count(*) from tasks where status <> 'done' and due_at < now())::int overdue,
        (select count(*) from tickets where status <> 'done')::int tickets, (select count(*) from prospects where owner_id is null and stage = 'new')::int pool`);
      data = `${parts.join("\n\n")}\n\nTeam-wide: ${open?.tasks} open tasks (${open?.overdue} overdue), ${open?.tickets} open tickets, ${open?.pool} new prospects not yet assigned.`;
      who = "Standouta team (excluding Amir)";
    } else {
      const m = await one<{ full_name: string; role: string; monthly_contact_target: number }>("select full_name, role, monthly_contact_target from members where user_id = $1", [target]);
      if (!m) throw new Error("Person not found.");
      data = `Role: ${m.role}. Monthly contact target: ${m.monthly_contact_target}.\n${summariseDays(await activityDays(target, 28))}`;
      who = m.full_name;
    }
    const content = await activityInsights({ who, scope: target === "team" ? "team" : "member", data });
    await q("insert into ai_insights (scope, user_id, content, created_by) values ($1,$2,$3,$4)", [target === "team" ? "team" : "member", target === "team" ? null : target, content, me.user_id]);
    revalidatePath("/activity");
    return { content };
  } catch (e) { return { error: aiError(e) }; }
}
