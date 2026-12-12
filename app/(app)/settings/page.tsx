import { getMe } from "@/lib/me";
import { one } from "@/lib/db";
import { PageHead, Section } from "@/components/ui";
import { InstallCard, NotificationSettings } from "@/components/pwa";

export const metadata = { title: "App & notifications · Standouta HQ" };
const DEFAULTS = { replies: true, tasks: true, meetings: true, followups: true, wins: true, digest: true, clients: true };

export default async function SettingsPage() {
  const me = await getMe();
  const row = await one<{ notify: typeof DEFAULTS | null; devices: number }>(
    "select m.notify, (select count(*)::int from push_subscriptions s where s.user_id = m.user_id) devices from members m where m.user_id = $1", [me.user_id]);
  return (
    <div className="space-y-5">
      <PageHead title="App & notifications" sub="Install Standouta HQ on each phone and computer you use, then choose what reaches you." />
      <Section title="Install the app"><InstallCard /></Section>
      <Section title="Notifications">
        <NotificationSettings vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} prefs={{ ...DEFAULTS, ...(row?.notify ?? {}) }} devices={row?.devices ?? 0} />
      </Section>
    </div>
  );
}
