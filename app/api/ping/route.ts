import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { q } from "@/lib/db";

/**
 * Time spent in HQ, counted only while an HQ tab is open, visible and in use. One "beat" a minute adds a minute;
 * a page view adds to the page count. Nothing outside HQ is seen or recorded. Each person sees these numbers on My activity.
 */
export async function POST(req: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response(null, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const beat = body?.beat ? 1 : 0, page = body?.page ? 1 : 0;
  await q(`insert into member_days (user_id, day, active_minutes, pages, last_beat, sessions)
           select $1, (now() at time zone 'Africa/Cairo')::date, $2, $3, case when $2 = 1 then now() end, 1
           where exists (select 1 from members where user_id = $1 and is_active)
           on conflict (user_id, day) do update set
             active_minutes = member_days.active_minutes + case when $2 = 1 and (member_days.last_beat is null or now() - member_days.last_beat > interval '50 seconds') then 1 else 0 end,
             sessions = member_days.sessions + case when member_days.last_seen < now() - interval '30 minutes' then 1 else 0 end,
             last_beat = case when $2 = 1 and (member_days.last_beat is null or now() - member_days.last_beat > interval '50 seconds') then now() else member_days.last_beat end,
             pages = member_days.pages + $3,
             last_seen = now()`, [session.user.id, beat, page]);
  return new Response(null, { status: 204 });
}
