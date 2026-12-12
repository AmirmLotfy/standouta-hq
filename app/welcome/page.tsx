import { redirect } from "next/navigation";
import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { settings } from "@/lib/data";
import { Welcome } from "@/components/welcome";

export const dynamic = "force-dynamic";
export const metadata = { title: "Welcome · Standouta HQ" };
const DEFAULTS = { replies: true, tasks: true, meetings: true, followups: true, wins: true, digest: true, clients: true, chat: true };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ again?: string }> }) {
  const me = await getMe();
  if (me.onboarded_at && !(await searchParams).again) redirect("/");
  const [cfg, row, lead] = await Promise.all([
    settings(),
    one<{ notify: typeof DEFAULTS | null; devices: number }>("select m.notify, (select count(*)::int from push_subscriptions s where s.user_id = m.user_id) devices from members m where m.user_id = $1", [me.user_id]),
    one<{ full_name: string }>("select full_name from members where role = 'manager' and is_active order by created_at limit 1"),
  ]);
  return (
    <Welcome me={{ user_id: me.user_id, full_name: me.full_name, role: me.role, color: me.color, title: me.title, phone: me.phone, bio: me.bio, avatar_v: me.avatar_v, target: me.monthly_contact_target }}
      manager={lead?.full_name ?? null} points={cfg.points} vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} prefs={{ ...DEFAULTS, ...(row?.notify ?? {}) }} devices={row?.devices ?? 0} />
  );
}
