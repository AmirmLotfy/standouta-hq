import { q, one } from "@/lib/db";
import type { Me } from "@/lib/me";

export type Member = { user_id: string; full_name: string; email: string; role: "owner" | "manager" | "member"; color: string; title: string | null; monthly_contact_target: number; is_active: boolean; send_as: string | null; avatar_v: string | null; onboarded_at: string | null };
export const members = () => q<Member>("select user_id, full_name, email, role, color, title, monthly_contact_target, is_active, send_as, onboarded_at, left(md5(avatar), 8) avatar_v from members where is_active order by case role when 'owner' then 0 when 'manager' then 1 else 2 end, full_name");

export async function settings() {
  const rows = await q<{ key: string; value: any }>("select key, value from settings");
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    targets: (m.targets ?? { team_contacts_per_month: 100, hero_proposals_per_month: 5 }) as { team_contacts_per_month: number; hero_proposals_per_month: number },
    points: (m.points ?? {}) as Record<string, number>,
    followUpDays: (m.follow_up_days ?? [3, 7, 14]) as number[],
    fx: (m.fx_to_sar ?? { SAR: 1 }) as Record<string, number>,
  };
}

/** Month starts in Cairo time. */
export const MONTH_START = "date_trunc('month', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'";

export const leaderboard = () => q<{ user_id: string; full_name: string; color: string; monthly_contact_target: number; points: number; contacted: number; replies: number; meetings: number; proposals: number; wins: number }>(`
  select m.user_id, m.full_name, m.color, m.monthly_contact_target,
    coalesce(sum(a.points),0)::int points,
    count(*) filter (where a.kind = 'email_sent' or (a.kind = 'call'))::int contacted,
    count(*) filter (where a.kind = 'reply')::int replies,
    count(*) filter (where a.kind = 'meeting')::int meetings,
    count(*) filter (where a.kind = 'proposal')::int proposals,
    count(*) filter (where a.kind = 'won')::int wins
  from members m
  left join activities a on a.actor_id = m.user_id and a.created_at >= ${MONTH_START}
  where m.is_active and m.role <> 'owner'
  group by m.user_id order by points desc`);

/** Tasks the viewer may see. */
export function taskScope(me: Me, alias = "t") {
  if (me.role === "owner") return "true";
  if (me.role === "manager") return `(not ${alias}.is_private)`;
  return `(not ${alias}.is_private and (${alias}.assignee_id = '${me.user_id.replace(/'/g, "")}' or ${alias}.created_by = '${me.user_id.replace(/'/g, "")}'))`;
}
/** Emails the viewer may read. */
export function emailScope(me: Me, alias = "e") {
  if (me.role !== "member") return "true";
  const id = me.user_id.replace(/'/g, "");
  return `(${alias}.sender_id = '${id}' or exists (select 1 from prospects pp where pp.id = ${alias}.prospect_id and pp.owner_id = '${id}'))`;
}

export const heroCount = () => one<{ n: number }>(`select count(*)::int n from activities where kind = 'hero_picked' and created_at >= ${MONTH_START}`);

/** Consecutive Cairo days (ending today or yesterday) with outreach or research, per member. */
export async function streaks(): Promise<Record<string, number>> {
  const rows = await q<{ actor_id: string; d: string }>(`select distinct actor_id, to_char((created_at at time zone 'Africa/Cairo')::date, 'YYYY-MM-DD') d
    from activities where kind in ('email_sent','call','researched') and created_at > now() - interval '40 days'`);
  const by: Record<string, Set<string>> = {};
  rows.forEach((r) => (by[r.actor_id] ??= new Set()).add(r.d));
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Cairo" }));
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const out: Record<string, number> = {};
  for (const [id, days] of Object.entries(by)) {
    const d = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
    if (!days.has(key(d))) d.setUTCDate(d.getUTCDate() - 1);
    let n = 0;
    while (days.has(key(d))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
    out[id] = n;
  }
  return out;
}
